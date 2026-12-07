// One administrator. Password is stored only as a scrypt hash; the login
// session is a signed, expiring, HttpOnly cookie.
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const scrypt = promisify(crypto.scrypt);

const WEEK = 7 * 24 * 60 * 60;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
}

async function checkPassword(password, stored) {
  const [, salt, hash] = stored.split(":");
  const expected = Buffer.from(hash || "", "hex");
  if (expected.length !== 64) return false;
  const key = await scrypt(String(password), Buffer.from(salt, "hex"), 64);
  return crypto.timingSafeEqual(key, expected);
}

function sessions(passwordHash, secure) {
  // derived from the password hash: changing the password logs everyone out
  const secret = crypto.createHash("sha256").update("session:" + passwordHash).digest();
  const sign = (v) => crypto.createHmac("sha256", secret).update(v).digest("base64url");
  const cookie = (value, age) =>
    `session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? "; Secure" : ""}`;
  const revoked = new Set(); // logged-out tokens

  const read = (req) => /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || "")?.[1];

  return {
    start() {
      const body = `${Date.now() + WEEK * 1000}.${crypto.randomBytes(9).toString("base64url")}`;
      return cookie(`${body}.${sign(body)}`, WEEK);
    },
    end(req) {
      const token = read(req);
      if (token) revoked.add(token);
      return cookie("", 0);
    },
    valid(req) {
      const token = read(req);
      if (!token || revoked.has(token)) return false;
      const [expires, nonce, signature = ""] = token.split(".");
      const good = Buffer.from(sign(`${expires}.${nonce}`));
      const given = Buffer.from(signature);
      return given.length === good.length && crypto.timingSafeEqual(given, good) && Number(expires) > Date.now();
    },
  };
}

module.exports = { hashPassword, checkPassword, sessions };

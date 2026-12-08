const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const envFile = path.join(root, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") process.loadEnvFile(envFile);

const { checkPassword, sessions } = require("../server/auth");
const profile = require("../profile");

const {
  ADMIN_PASSWORD_HASH,
  SECURE_COOKIE,
  TRUST_PROXY,
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
} = process.env;

if (!ADMIN_PASSWORD_HASH) throw new Error("ADMIN_PASSWORD_HASH is not configured.");
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required for the Vercel version.");
}

const session = sessions(ADMIN_PASSWORD_HASH, SECURE_COOKIE === "1");
const MAX_UPLOAD = 25 * 1024 * 1024;
const MAX_CAPTION = 2200;
const MAX_TEXT = 500;
const BUCKET = "posts";
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const failures = new Map();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(data));
}

async function readJson(req, max = 50000) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > max) throw new HttpError(413, "Request too large.");
  }
  try {
    return JSON.parse(body || "{}");
  } catch {
    throw new HttpError(400, "Bad request.");
  }
}

function clientIp(req) {
  const forwarded = TRUST_PROXY === "1" && req.headers["x-forwarded-for"];
  return forwarded ? forwarded.split(",").pop().trim() : req.socket?.remoteAddress || "unknown";
}

function requireAdmin(req) {
  if (!session.valid(req)) throw new HttpError(401, "Please log in.");
}

function assertWriteHeader(req) {
  if (req.headers["x-requested-with"] !== "archive") {
    throw new HttpError(403, "Forbidden.");
  }
}

function supabaseHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_SECRET_KEY,
    ...extra,
  };
  if (SUPABASE_SECRET_KEY.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;
  }
  return headers;
}

async function supabase(route, options = {}) {
  const base = SUPABASE_URL.replace(/\/+$/, "");
  const response = await fetch(base + route, {
    ...options,
    headers: supabaseHeaders(options.headers || {}),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase ${response.status}: ${text}`);
  }

  return text ? JSON.parse(text) : null;
}

function storagePathUrl(pathname) {
  return `${SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET}/${pathname
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

function signedUploadRoute(pathname) {
  return `/storage/v1/object/upload/sign/${BUCKET}/${pathname
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

async function createSignedUpload(pathname) {
  const data = await supabase(signedUploadRoute(pathname), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  if (!data?.url) throw new Error("Supabase did not return a signed upload URL.");

  // data.url is relative to the Storage API, so "/storage/v1" must be added
  const signedUrl = new URL(`${SUPABASE_URL.replace(/\/+$/, "")}/storage/v1${data.url}`);
  const token = signedUrl.searchParams.get("token");
  if (!token) throw new Error("Supabase did not return an upload token.");

  return {
    path: pathname,
    token,
    signedUrl: signedUrl.toString(),
  };
}

// Editable profile fields live in Supabase; profile.js is the fallback.
async function getProfile() {
  try {
    const [row] = await supabase("/rest/v1/profile?id=eq.1&select=*");
    if (!row) return profile;
    return { ...profile, bio: row.bio, profileImage: row.image_url || profile.profileImage };
  } catch (error) {
    console.error(error);
    return profile;
  }
}

async function saveProfile({ bio, path }) {
  if (path !== undefined && !/^avatar\/[-a-f0-9]+\.webp$/.test(path)) {
    throw new HttpError(400, "Invalid photo path.");
  }
  let old;
  try {
    [old] = await supabase("/rest/v1/profile?id=eq.1&select=*");
  } catch (error) {
    console.error(error);
    throw new HttpError(500, "Profile table not reachable. Run profile.sql in Supabase.");
  }

  const imageUrl = path ? storagePathUrl(path) : old?.image_url || null;
  await supabase("/rest/v1/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      id: 1,
      bio: String(bio ?? "").trim().slice(0, 300),
      image_url: imageUrl,
      updated_at: new Date().toISOString(),
    }),
  });

  if (path && old?.image_url) await removeStorageFiles([old.image_url]).catch(console.error);
  return getProfile();
}

async function listPosts() {
  return supabase("/rest/v1/posts?select=*&order=created_at.desc,id.desc");
}

async function insertPost({ paths, caption }) {
  const [imagePath, thumbPath, thumbSmPath] = paths;
  const rows = await supabase("/rest/v1/posts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      image_url: storagePathUrl(imagePath),
      thumb_url: storagePathUrl(thumbPath),
      thumb_sm_url: storagePathUrl(thumbSmPath),
      caption: String(caption ?? "").trim().slice(0, MAX_CAPTION),
    }),
  });
  return rows[0];
}

async function updateCaption(id, caption) {
  const rows = await supabase(`/rest/v1/posts?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      caption: String(caption ?? "").trim().slice(0, MAX_CAPTION),
      updated_at: new Date().toISOString(),
    }),
  });
  return rows[0] || null;
}

async function removePost(id) {
  const rows = await supabase(`/rest/v1/posts?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  });
  return rows[0] || null;
}

// Plain text posts (table: public.texts, see texts.sql)
async function texts(route, options) {
  try {
    return await supabase(`/rest/v1/texts${route}`, options);
  } catch (error) {
    console.error(error);
    throw new HttpError(500, "Texts table not reachable. Run texts.sql in Supabase.");
  }
}

function cleanText(value) {
  const body = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) throw new HttpError(400, "Write something first.");
  if (body.length > MAX_TEXT) throw new HttpError(400, `Maximum ${MAX_TEXT} characters.`);
  return body;
}

const returning = { "Content-Type": "application/json", Prefer: "return=representation" };

async function removeStorageFiles(urls) {
  const paths = urls
    .filter(Boolean)
    .map((url) => {
      try {
        const pathname = new URL(url).pathname;
        const marker = `/storage/v1/object/public/${BUCKET}/`;
        const index = pathname.indexOf(marker);
        return index >= 0 ? decodeURIComponent(pathname.slice(index + marker.length)) : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  if (!paths.length) return;

  await supabase(`/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: paths }),
  });
}

async function api(req, res) {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const method = req.method || "GET";

  if (method === "GET" && pathname === "/api/profile") {
    return json(res, 200, await getProfile());
  }

  if (method === "GET" && pathname === "/api/posts") {
    return json(res, 200, await listPosts());
  }

  if (method === "GET" && pathname === "/api/texts") {
    return json(res, 200, await texts("?select=*&order=created_at.desc,id.desc"));
  }

  if (method === "GET" && pathname === "/api/me") {
    return json(res, 200, { admin: session.valid(req) });
  }

  assertWriteHeader(req);

  if (method === "POST" && pathname === "/api/login") {
    const ip = clientIp(req);
    const now = Date.now();
    let entry = failures.get(ip);

    if (!entry || entry.until < now) {
      entry = { count: 0, until: now + 15 * 60 * 1000 };
      failures.set(ip, entry);
    }

    if (entry.count >= 5) {
      throw new HttpError(429, "Too many attempts. Wait 15 minutes.");
    }

    entry.count++;

    const { password } = await readJson(req, 20000);
    if (!(await checkPassword(password ?? "", ADMIN_PASSWORD_HASH))) {
      throw new HttpError(401, "Wrong password.");
    }

    failures.delete(ip);
    return json(res, 200, { admin: true }, { "Set-Cookie": session.start() });
  }

  requireAdmin(req);

  if (method === "POST" && pathname === "/api/logout") {
    return json(res, 200, { admin: false }, { "Set-Cookie": session.end(req) });
  }

  if (method === "POST" && pathname === "/api/profile/upload-url") {
    return json(res, 200, await createSignedUpload(`avatar/${crypto.randomUUID()}.webp`));
  }

  if (method === "PUT" && pathname === "/api/profile") {
    return json(res, 200, await saveProfile(await readJson(req)));
  }

  if (method === "POST" && pathname === "/api/upload-url") {
    const body = await readJson(req);
    const files = Array.isArray(body.files) ? body.files : [];

    if (files.length !== 3) throw new HttpError(400, "Three upload variants are required.");
    if (files.some((file) => !file || typeof file.size !== "number" || file.size <= 0 || file.size > MAX_UPLOAD)) {
      throw new HttpError(400, "Invalid image size.");
    }

    const baseId = crypto.randomUUID();
    const specs = [
      { key: "main", suffix: "main.webp" },
      { key: "thumb", suffix: "thumb.webp" },
      { key: "thumb_sm", suffix: "thumb-sm.webp" },
    ];

    const uploads = {};
    for (const spec of specs) {
      const pathname = `${baseId}/${spec.suffix}`;
      uploads[spec.key] = await createSignedUpload(pathname);
    }

    return json(res, 200, uploads);
  }

  if (method === "POST" && pathname === "/api/posts") {
    const body = await readJson(req);
    const paths = Array.isArray(body.paths) ? body.paths : [];

    if (paths.length !== 3 || paths.some((p) => typeof p !== "string")) {
      throw new HttpError(400, "Invalid uploaded files.");
    }

    const first = paths[0];
    const base = first.replace(/\/main\.webp$/, "");
    const expected = [`${base}/main.webp`, `${base}/thumb.webp`, `${base}/thumb-sm.webp`];
    if (!base || paths.some((p, i) => p !== expected[i]) || paths.some((p) => !/^[-a-zA-Z0-9_]+\/(?:main|thumb|thumb-sm)\.webp$/.test(p))) {
      throw new HttpError(400, "Invalid upload paths.");
    }

    try {
      const post = await insertPost({
        paths,
        caption: body.caption,
      });
      return json(res, 201, post);
    } catch (error) {
      await removeStorageFiles(paths.map(storagePathUrl)).catch(() => {});
      throw error;
    }
  }

  // everything below requireAdmin() is admin only
  if (method === "POST" && pathname === "/api/texts") {
    const { body } = await readJson(req);
    const [row] = await texts("", {
      method: "POST",
      headers: returning,
      body: JSON.stringify({ body: cleanText(body) }),
    });
    return json(res, 201, row);
  }

  const textMatch = /^\/api\/texts\/(\d+)$/.exec(pathname);

  if (textMatch && (method === "PATCH" || method === "DELETE")) {
    const options = { method, headers: returning };
    if (method === "PATCH") {
      const { body } = await readJson(req);
      options.body = JSON.stringify({ body: cleanText(body), updated_at: new Date().toISOString() });
    }
    const [row] = await texts(`?id=eq.${Number(textMatch[1])}`, options);
    if (!row) throw new HttpError(404, "Text not found.");
    return json(res, 200, row);
  }

  const match = /^\/api\/posts\/(\d+)$/.exec(pathname);

  if (match && method === "PATCH") {
    const body = await readJson(req);
    const post = await updateCaption(Number(match[1]), body.caption);
    if (!post) throw new HttpError(404, "Post not found.");
    return json(res, 200, post);
  }

  if (match && method === "DELETE") {
    const post = await removePost(Number(match[1]));
    if (!post) throw new HttpError(404, "Post not found.");
    await removeStorageFiles([post.image_url, post.thumb_url, post.thumb_sm_url]);
    return json(res, 200, { deleted: post.id });
  }

  throw new HttpError(404, "Not found.");
}

module.exports = async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob: https://*.supabase.co; " +
    "style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
    "frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );

  try {
    await api(req, res);
  } catch (error) {
    console.error(error);
    if (res.headersSent) return res.end();
    json(res, error.status || 500, {
      error: error.status ? error.message : "Server error.",
    });
  }
};

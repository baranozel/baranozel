// npm run set-password  ->  writes ADMIN_PASSWORD_HASH into .env
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { hashPassword } = require("./auth");

const root = path.join(__dirname, "..");
const envFile = path.join(root, ".env");
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

rl.question("New admin password (min 10 characters, visible while typing): ", async (password) => {
  rl.close();
  if (password.length < 10) {
    console.error("Too short. Nothing changed.");
    process.exit(1);
  }
  const source = fs.existsSync(envFile) ? envFile : path.join(root, ".env.example");
  const line = `ADMIN_PASSWORD_HASH=${await hashPassword(password)}`;
  let env = fs.readFileSync(source, "utf8");
  env = /^ADMIN_PASSWORD_HASH=.*$/m.test(env) ? env.replace(/^ADMIN_PASSWORD_HASH=.*$/m, line) : `${env}\n${line}\n`;
  fs.writeFileSync(envFile, env);
  console.log("Saved to .env (restart the server). Online hosts: copy this line into their settings:\n" + line);
});

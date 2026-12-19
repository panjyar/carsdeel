const { createInterface } = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const { Pool } = require("pg");
const argon2 = require("argon2");
require("dotenv/config");

async function promptHidden(label) {
  stdout.write(label);
  if (!stdin.isTTY) throw new Error("Run this script from an interactive terminal");
  stdin.setRawMode(true);
  stdin.resume();
  let value = "";
  return new Promise((resolve, reject) => {
    const onData = (chunk) => {
      const key = chunk.toString("utf8");
      if (key === "\u0003") { cleanup(); reject(new Error("Cancelled")); }
      else if (key === "\r" || key === "\n") { cleanup(); stdout.write("\n"); resolve(value); }
      else if (key === "\u007f") value = value.slice(0, -1);
      else if (key >= " ") value += key;
    };
    const cleanup = () => { stdin.off("data", onData); stdin.setRawMode(false); stdin.pause(); };
    stdin.on("data", onData);
  });
}

async function main() {
  const email = (await promptHidden("Admin email: ")).trim();
  const password = await promptHidden("Admin password: ");
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) throw new Error("Provide a valid email and a password of at least 12 characters");
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query("INSERT INTO users(role,email,password_hash) VALUES ('ADMIN',$1,$2)", [email, hash]);
    stdout.write("Admin account provisioned.\n");
  } finally { await pool.end(); }
}

main().catch((error) => { stdout.write(`Admin provisioning failed: ${error.message}\n`); process.exitCode = 1; });

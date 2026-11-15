/* Test harness helper: top up a test account in the schema the studio is using.
   The welcome bonus is throttled per network on purpose, so a machine that has been signing up all
   morning legitimately gets 0 tokens. The tests need to spend some, so this writes them directly —
   test accounts only, email must end in @zin-test.dev. */
import { neon } from "@neondatabase/serverless";
import fs from "fs";

const email = process.argv[2];
const amount = Number(process.argv[3] || 7000);
if (!email || !email.endsWith("@zin-test.dev")) {
  console.error("refusing: not a test account");
  process.exit(1);
}

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
/* which schema: the deployed site uses "public"; a local run uses "dev" (DB_SCHEMA in .env.local) */
const schema = (process.argv[4] || process.env.DB_SCHEMA || "public").replace(/[^a-z0-9_]/gi, "");
const sql = neon(env.DATABASE_URL);
await sql.query(`update "${schema}".users set tokens = tokens + ${amount} where email = '${email.replace(/'/g, "''")}'`);
console.log("granted");

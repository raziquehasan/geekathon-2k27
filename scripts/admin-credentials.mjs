import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@#\\]+@[^\s@#\\]+\.[^\s@#\\]+$/.test(email)) {
  console.error("Usage: node scripts/admin-credentials.mjs your-admin@example.com");
  process.exit(1);
}

const password = randomBytes(18).toString("base64url");
const passwordHash = await hash(password, 12);
const secret = randomBytes(48).toString("base64url");

console.log(`Admin password (store privately): ${password}`);
console.log("Add these three lines to .env.local:");
console.log(`ADMIN_EMAIL="${email.replaceAll("$", "\\$")}"`);
console.log(`ADMIN_PASSWORD_HASH='${passwordHash.replaceAll("$", "\\$")}'`);
console.log(`JWT_SECRET="${secret}"`);

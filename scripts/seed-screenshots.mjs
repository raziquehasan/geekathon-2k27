// Seeds an isolated screenshot database and serves the production build.
// Synthetic data only — the dropDatabase() below is guarded by
// scripts/isolated-test-db.mjs and requires
// GEEKATHON_ISOLATED_TEST_DB=disposable-local-only plus a loopback URI.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import { assertIsolatedTestDatabase } from "./isolated-test-db.mjs";

const require = createRequire(import.meta.url);
const { MongoClient, ObjectId } = mongoose.mongo;
const uri = assertIsolatedTestDatabase(
  "mongodb://127.0.0.1:27197/geekathon_shots?directConnection=true",
  { label: "seed-screenshots.mjs" },
).uri;
const port = process.env.SHOT_PORT ?? "32200";
const base = `http://127.0.0.1:${port}`;

const mongo = await MongoClient.connect(uri);
const db = mongo.db();
await db.dropDatabase();

const competitions = ["agentic-ai", "dsa-challenge", "english-speaking"];
await db.collection("eventsettings").insertOne({
  _id: "geekathon-2k27",
  events: Object.fromEntries(competitions.map((event) => [event, { registrationOpen: true }])),
  venue: "MACET Campus, Patna",
  schedulePublished: true,
});

const people = [
  ["Aarav Sharma", "aarav.sharma@example.test", "042/23", "Alpha leaders"],
  ["Diya Verma", "diya.verma@example.test", "017/23", "Alpha member"],
  ["Ishaan Khan", "ishaan.khan@example.test", "103/23", "Alpha member"],
  ["Meera Iyer", "meera.iyer@example.test", "088/23", "Beta leader"],
  ["Arjun Nair", "arjun.nair@example.test", "055/23", "Beta member"],
  ["Sara Ali", "sara.ali@example.test", "071/23", "Beta member"],
  ["Rohan Das", "rohan.das@example.test", "134/23", "Gamma leader"],
  ["Priya Singh", "priya.singh@example.test", "029/23", "Gamma member"],
  ["Kabir Mehta", "kabir.mehta@example.test", "160/23", "Awaiting team"],
  ["Ananya Rao", "ananya.rao@example.test", "047/23", "Awaiting team"],
];
const ids = {};
for (const [index, [fullName, email, rollNumber]] of people.entries()) {
  const _id = new ObjectId();
  ids[email.split("@")[0].replace(".", "-")] = _id;
  await db.collection("students").insertOne({
    _id, fullName, email, phone: `98765${String(10000 + index).slice(-5)}`, college: "MACET",
    collegeKey: "macet", course: "B.Tech", rollNumber, rollNumberKey: rollNumber.replace(/\D/g, ""),
    branch: "Computer Science and Engineering (CSE Core)", batch: "2023", semester: 5, semesterOrYear: "5",
    createdAt: new Date(), updatedAt: new Date(),
  });
}
const s = (key) => ids[key];
const regId = (n) => `GK27-SHOT${String(n).padStart(8, "0")}`;
let regCount = 0;
const reg = async (student, event, status, team = null) => {
  regCount += 1;
  const now = new Date();
  await db.collection("registrations").insertOne({
    student, event, registrationId: regId(regCount), status, team,
    rollNumber: "042/23", academics: { course: "B.Tech", branch: "Computer Science and Engineering (CSE Core)", batch: "2023", semester: "5" },
    createdAt: now, updatedAt: now,
  });
  return regId(regCount);
};

const alpha = new ObjectId();
const beta = new ObjectId();
const gamma = new ObjectId();
const solo = new ObjectId();
const teamDocs = [
  { _id: alpha, teamName: "Neural Navigators", teamCode: "ALPHA01", leader: s("aarav-sharma"),
    members: [s("aarav-sharma"), s("diya-verma"), s("ishaan-khan")], status: "active", recruitmentStatus: "open",
    recruitmentUpdatedAt: new Date(), recruitmentUpdatedBy: "admin@geekathon.test", problemStatement: null },
  { _id: beta, teamName: "Syntax Syndicate", teamCode: "BETA002", leader: s("meera-iyer"),
    members: [s("meera-iyer"), s("arjun-nair"), s("sara-ali")], status: "active", recruitmentStatus: "paused",
    recruitmentUpdatedAt: new Date(), recruitmentUpdatedBy: "admin@geekathon.test", problemStatement: null },
  { _id: gamma, teamName: "Debug Dynasty", teamCode: "GAMMA03", leader: s("rohan-das"),
    members: [s("rohan-das"), s("priya-singh")], status: "active", recruitmentStatus: "closed", problemStatement: null },
  { _id: solo, teamName: "Solo Spark", teamCode: "SOLO004", leader: s("ananya-rao"),
    members: [s("ananya-rao")], status: "active", recruitmentStatus: "closed", problemStatement: null },
];
for (const doc of teamDocs) { doc.createdAt = new Date(); doc.updatedAt = new Date(); }
await db.collection("teams").insertMany(teamDocs);
for (const member of [s("aarav-sharma"), s("diya-verma"), s("ishaan-khan")]) await reg(member, "agentic-ai", "registered", alpha);
for (const member of [s("meera-iyer"), s("arjun-nair"), s("sara-ali")]) await reg(member, "agentic-ai", "registered", beta);
for (const member of [s("rohan-das"), s("priya-singh")]) await reg(member, "agentic-ai", "registered", gamma);
await reg(s("ananya-rao"), "agentic-ai", "registered", solo);
await reg(s("kabir-mehta"), "agentic-ai", "awaiting_team");
await reg(s("ananya-rao"), "dsa", "registered");

await db.collection("teamapplications").insertMany([
  { registrationId: "GK27-SHOT00000011", student: s("kabir-mehta"), team: alpha, message: "Built two hackathon projects last year.",
    status: "pending_verification", createdAt: new Date(Date.now() - 86400000), updatedAt: new Date(Date.now() - 86400000) },
  { registrationId: "GK27-SHOT00000012", student: s("ananya-rao"), team: alpha, message: "", 
    status: "pending_decision", verifiedBy: "admin@geekathon.test", verifiedAt: new Date(Date.now() - 3600000),
    createdAt: new Date(Date.now() - 7200000), updatedAt: new Date(Date.now() - 3600000) },
  { registrationId: "GK27-SHOT00000013", student: s("priya-singh"), team: beta, status: "accepted",
    decidedBy: "admin@geekathon.test", decidedAt: new Date(Date.now() - 86400000 * 2),
    leaderDecision: "accepted", createdAt: new Date(Date.now() - 86400000 * 3), updatedAt: new Date() },
  { registrationId: "GK27-SHOT00000014", student: null, team: gamma, status: "closed", closedReason: "This team is not recruiting.",
    createdAt: new Date(), updatedAt: new Date() },
]);
await db.collection("organizernotifications").insertMany([
  { kind: "member_removed", student: s("kabir-mehta"), team: gamma, note: "Inform the student immediately that they were removed from the team.",
    status: "pending", createdAt: new Date() },
  { kind: "team_joined", student: s("priya-singh"), team: beta, note: "Confirm the student has been informed they joined the team.",
    status: "pending", createdAt: new Date(Date.now() - 3600000) },
]);
await db.collection("registrationchangerequests").insertOne({
  registrationId: "GK27-SHOT00000001", category: "recruitment", recruitmentAction: "open",
  message: "Please open recruitment for our team — we have two open seats.",
  status: "pending", createdAt: new Date(),
});

const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", port], {
  env: {
    ...process.env,
    MONGODB_URI: uri,
    ADMIN_EMAIL: "admin@geekathon.test",
    JWT_SECRET: "screenshot-secret-not-for-production",
    ADMIN_PASSWORD_HASH: "$2b$10$8n38Kz2dQJCOzGZxlMYgj.3KRjZLp5ywUXOir99xfR5nvsq5/tDqm",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
server.stdout.on("data", (d) => process.stdout.write(d));
server.stderr.on("data", (d) => process.stderr.write(d));
console.log(`Screenshot server on ${base} (db: geekathon_shots)`);
process.on("SIGINT", () => { server.kill(); process.exit(0); });

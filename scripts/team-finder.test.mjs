import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { SignJWT } from "jose";
import mongoose from "mongoose";
import { assertIsolatedTestDatabase } from "./isolated-test-db.mjs";

const require = createRequire(import.meta.url);
const { MongoClient } = mongoose.mongo;
const mongoHost = process.env.GEEKATHON_TEST_MONGO_HOST ?? "127.0.0.1:27197";
const databaseName = `geekathon_tf_${randomUUID().replaceAll("-", "")}`;
// Fail fast unless explicitly confirmed as a disposable loopback database.
// The URI is constructed here — never sourced from MONGODB_URI.
const uri = assertIsolatedTestDatabase(
  `mongodb://${mongoHost}/${databaseName}?directConnection=true`,
  { label: "team-finder.test.mjs" },
).uri;
const port = process.env.GEEKATHON_TEST_PORT ?? "32198";
const base = `http://127.0.0.1:${port}`;
const adminEmail = "admin@example.test";
const adminSecret = randomUUID();
const joiningCutoff = Date.parse("2027-01-06T00:00:00+05:30");
const departureCutoff = Date.parse("2027-01-05T00:00:00+05:30");
const competitions = ["agentic-ai", "dsa-challenge", "english-speaking"];
const branches = [
  ["Computer Science and Engineering (CSE Core)", "0"],
  ["Artificial Intelligence (AI)", "5"],
];
let requestNumber = 0;

function submission(label, overrides = {}) {
  return {
    fullName: "Finder Student",
    email: `${label}@example.test`,
    phone: "9000000000",
    college: "MACET",
    course: "B.Tech",
    branch: branches[0][0],
    batch: "2023",
    semester: "1",
    rollNumberInput: { mode: "generated", studentNumber: "90" },
    competitions: ["agentic-ai"],
    agentic: { mode: "create-team", teamName: `Finder Team ${label}` },
    ...overrides,
  };
}

async function post(path, body, headers = {}) {
  const response = await fetch(`${base}/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `192.0.2.${++requestNumber}`, ...headers },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  return { status: response.status, ...result };
}

const register = (body) => post("registration", body);
const applyTo = (body) => post("public/team-applications", body);
const expectStatus = (result, status) => assert.equal(result.status, status, JSON.stringify(result));

async function waitForApp(server, getLogs) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(getLogs());
    if (getLogs().includes("Ready in")) {
      try {
        const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) });
        if (health.ok) return;
      } catch {
        // The newly spawned server may still be starting.
      }
    }
    await delay(200);
  }
  throw new Error(`Local app did not become healthy.\n${getLogs()}`);
}

test("team finder and recruitment on an isolated MongoDB replica set", { timeout: 180_000 }, async (t) => {
  const mongo = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const db = mongo.db();
  t.after(async () => {
    await db.dropDatabase();
    await mongo.close();
  });
  const hello = await db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, "A local writable replica set is required for transactions.");
  const students = db.collection("students");
  const registrations = db.collection("registrations");
  const teams = db.collection("teams");
  const applications = db.collection("teamapplications");
  const notifications = db.collection("organizernotifications");
  const settings = db.collection("eventsettings");
  const audits = db.collection("registrationaudits");
  const settingsAudits = db.collection("settingsaudits");
  await settings.insertOne({
    _id: "geekathon-2k27",
    events: Object.fromEntries(competitions.map((event) => [event, { registrationOpen: true }])),
  });
  await students.createIndex({ collegeKey: 1, rollNumber: 1 }, {
    unique: true, partialFilterExpression: { collegeKey: { $type: "string" } },
  });

  const clockDir = await mkdtemp(join(tmpdir(), "geekathon-tf-clock-"));
  const clockFile = join(clockDir, "time");
  const clockScript = join(clockDir, "clock.cjs");
  // Start before the earlier departure cutoff so departures stay allowed.
  await writeFile(clockFile, String(departureCutoff - 1));
  await writeFile(clockScript, `
    const fs = require("node:fs");
    const clock = process.env.GEEKATHON_ISOLATED_TEST_CLOCK;
    let time = Number(fs.readFileSync(clock, "utf8"));
    setInterval(() => {
      const value = Number(fs.readFileSync(clock, "utf8"));
      if (value > 0) time = value;
    }, 25).unref();
    Date.now = () => time;
  `);
  const server = spawn(process.execPath, ["--require", clockScript, require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", port], {
    env: { ...process.env, MONGODB_URI: uri, ADMIN_EMAIL: adminEmail, JWT_SECRET: adminSecret, GEEKATHON_ISOLATED_TEST_CLOCK: clockFile },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  t.after(async () => {
    server.kill();
    await rm(clockDir, { recursive: true, force: true });
  });
  let logs = "";
  server.stdout.on("data", (data) => { logs += data; });
  server.stderr.on("data", (data) => { logs += data; });
  await waitForApp(server, () => logs);
  const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setSubject(adminEmail).setIssuer("geekathon-2k27").setAudience("geekathon-admin")
    .setExpirationTime(Math.floor(Date.now() / 1_000) + 600)
    .sign(new TextEncoder().encode(adminSecret));
  const headers = { Cookie: `geekathon_admin=${token}` };
  async function admin(path, body, method = body === undefined ? "GET" : "PATCH", authorized = true) {
    const response = await fetch(`${base}/api/admin/${path}`, {
      method,
      headers: { ...(authorized ? headers : {}), ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.headers.get("content-type")?.includes("text/csv")) {
      return { status: response.status, csv: await response.text() };
    }
    const result = await response.json().catch(() => null);
    return { status: response.status, ...result };
  }
  const manage = (id, action) => admin(`student-management/${id}`, action);
  const requestChange = (registrationId, details = {}) => post("manage-registration", {
    registrationId, category: "recruitment", message: "Please review this recruitment request.", ...details,
  });
  const setClock = async (value) => { await writeFile(clockFile, String(value)); await delay(120); };
  const findTeams = async () => (await (await fetch(`${base}/api/public/find-a-team`)).json()).data;
  const studentOf = async (label) => (await students.findOne({ email: `${label}@example.test` }))._id;
  const registrationOf = async (label, event = "agentic-ai") =>
    registrations.findOne({ student: await studentOf(label), event });
  const verify = (id) => admin(`team-applications/${id}`, { action: "verify", verified: true });
  const approveApp = (id, extra = {}) => admin(`team-applications/${id}`, {
    action: "approve", verified: true, consentConfirmed: true, leaderDecision: "accepted", ...extra,
  });
  const rejectApp = (id, extra = {}) => admin(`team-applications/${id}`, {
    action: "reject", verified: true, leaderDecision: "rejected", ...extra,
  });

  // ---------- Recruitment lifecycle ----------

  let leaderId;
  let leaderReg;
  let teamId;
  let teamCode;

  await t.test("teams are closed for recruitment by default and only leaders can open them", async () => {
    expectStatus(await register(submission("finder-leader", {
      rollNumberInput: { mode: "generated", studentNumber: "01" },
    })), 201);
    leaderId = await studentOf("finder-leader");
    leaderReg = await registrationOf("finder-leader");
    const team = await teams.findOne({ leader: leaderId });
    teamId = team._id;
    teamCode = team.teamCode;
    assert.equal(team.recruitmentStatus ?? "closed", "closed");
    assert.deepEqual(await findTeams(), []);

    // Direct admin control works without a request.
    expectStatus(await admin(`team-recruitment/${teamId}`, { status: "open" }), 200);
    const open = await findTeams();
    assert.equal(open.length, 1);
    assert.equal(open[0].teamName, "Finder Team finder-leader");
    assert.equal(open[0].memberCount, 1);
    assert.equal(open[0].slotsAvailable, 5);
    assert.equal(open[0].recruitmentStatus, "open");

    // Public payload privacy: no contact details, codes, or registration IDs.
    const serialized = JSON.stringify(open[0]);
    for (const forbidden of ["@example.test", "9000000000", teamCode, leaderReg.registrationId, "email", "phone"]) {
      assert.ok(!serialized.includes(forbidden), `public card leaked ${forbidden}`);
    }
    assert.match(open[0].leaderRollMasked, /•/);
    assert.ok(!open[0].leaderRollMasked.includes("01/23"));

    // Pause hides the team; resume shows it again.
    expectStatus(await admin(`team-recruitment/${teamId}`, { status: "paused" }), 200);
    assert.deepEqual(await findTeams(), []);
    expectStatus(await admin(`team-recruitment/${teamId}`, { status: "open" }), 200);
    assert.equal((await findTeams()).length, 1);
    expectStatus(await admin(`team-recruitment/${teamId}`, { status: "closed" }), 200);
    assert.deepEqual(await findTeams(), []);
  });

  await t.test("leader recruitment requests require organizer verification and leader authority", async () => {
    // A non-leader member cannot change recruitment through the request flow.
    expectStatus(await register(submission("finder-member", {
      rollNumberInput: { mode: "generated", studentNumber: "02" },
      competitions: ["dsa-challenge"],
      agentic: undefined,
    })), 201);
    const memberId = await studentOf("finder-member");
    const memberReg = await registrationOf("finder-member", "dsa");
    expectStatus(await manage(leaderId, { kind: "add-member", memberId: String(memberId), consentConfirmed: true }), 200);

    // Member submits a recruitment request; applying it must fail with 403.
    expectStatus(await requestChange(memberReg.registrationId, { recruitmentAction: "open" }), 202);
    const memberRequests = await admin("change-requests?status=pending");
    const memberRequest = memberRequests.data.find((row) => row.registrationId === memberReg.registrationId);
    assert.equal(memberRequest.category, "recruitment");
    assert.equal(memberRequest.recruitmentAction, "open");
    expectStatus(await admin(`change-requests/${memberRequest.id}`, {
      decision: "applied", verified: true,
      action: { kind: "set-recruitment", status: "open" },
    }), 403);
    assert.equal((await teams.findOne({ _id: teamId })).recruitmentStatus, "closed");

    // The leader's own request applies cleanly.
    expectStatus(await requestChange(leaderReg.registrationId, { recruitmentAction: "open" }), 202);
    const leaderRequests = await admin("change-requests?status=pending");
    const leaderRequest = leaderRequests.data.find((row) => row.registrationId === leaderReg.registrationId);
    expectStatus(await admin(`change-requests/${leaderRequest.id}`, {
      decision: "applied", verified: true,
      action: { kind: "set-recruitment", status: "open" },
    }), 200);
    assert.equal((await teams.findOne({ _id: teamId })).recruitmentStatus, "open");
    assert.equal((await findTeams()).length, 1);

    // Mismatched action is rejected.
    expectStatus(await requestChange(leaderReg.registrationId, { recruitmentAction: "pause" }), 202);
    const pauseRequest = (await admin("change-requests?status=pending")).data
      .find((row) => row.registrationId === leaderReg.registrationId);
    expectStatus(await admin(`change-requests/${pauseRequest.id}`, {
      decision: "applied", verified: true,
      action: { kind: "set-recruitment", status: "open" },
    }), 409);
  });

  await t.test("applications are opaque, deduplicated, and restricted to eligible registrations", async () => {
    // Reopen recruitment for application tests.
    await admin(`team-recruitment/${teamId}`, { status: "open" });

    // Unknown registration IDs get the same acknowledgement.
    const unknown = await applyTo({ registrationId: "GK27-DOES-NOT-EXIST", teamId: String(teamId), message: "hi" });
    expectStatus(unknown, 202);
    const stored = await applications.findOne({ registrationId: "GK27-DOES-NOT-EXIST" });
    // Unresolvable IDs stay pending_verification: marking them closed would
    // reveal whether a private registration ID exists.
    assert.equal(stored.status, "pending_verification");
    assert.equal(stored.student, undefined);

    // A student without a Skill Issue? registration cannot apply.
    const dsaOnly = await register(submission("finder-dsa", {
      rollNumberInput: { mode: "generated", studentNumber: "03" },
      competitions: ["dsa-challenge"],
      agentic: undefined,
    }));
    expectStatus(dsaOnly, 201);
    const dsaReg = (await registrations.findOne({ student: await studentOf("finder-dsa"), event: "dsa" }));
    const dsaApply = await applyTo({ registrationId: dsaReg.registrationId, teamId: String(teamId) });
    expectStatus(dsaApply, 202);
    const dsaApp = await applications.findOne({ registrationId: dsaReg.registrationId });
    assert.equal(dsaApp.status, "closed");

    // An eligible awaiting-team student applies; response stays opaque.
    // finder-member has no agentic registration, so create a proper applicant.
    expectStatus(await register(submission("finder-applicant", {
      rollNumberInput: { mode: "generated", studentNumber: "04" },
      competitions: ["agentic-ai"],
      agentic: { mode: "join-team", teamCode: "NONEXIST" },
    })), 404);
    // Join-team with a bad code fails; register with create-team then leave.
    expectStatus(await register(submission("finder-applicant", {
      rollNumberInput: { mode: "generated", studentNumber: "04" },
    })), 201);
    const applicant = await studentOf("finder-applicant");
    const applicantReg = await registrationOf("finder-applicant");
    const applicantTeam = await teams.findOne({ leader: applicant });

    // Move the applicant to awaiting_team via admin removal from their own team:
    // simplest is voluntary departure through manageStudent.
    expectStatus(await manage(applicant, {
      kind: "participation", events: [],
      confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"],
    }), 200);
    let row = await registrations.findOne({ _id: applicantReg._id });
    assert.equal(row.status, "awaiting_team");
    assert.equal(row.team, null);
    assert.equal(row.registrationId, applicantReg.registrationId);
    assert.equal((await teams.findOne({ _id: applicantTeam._id })).status, "cancelled");

    const first = await applyTo({ registrationId: applicantReg.registrationId, teamId: String(teamId), message: "Interested!" });
    expectStatus(first, 202);
    const second = await applyTo({ registrationId: applicantReg.registrationId, teamId: String(teamId) });
    expectStatus(second, 202);
    assert.equal(await applications.countDocuments({ student: applicant, team: teamId, status: { $in: ["pending_verification", "pending_decision"] } }), 1);
    assert.equal(await applications.countDocuments({ registrationId: applicantReg.registrationId }), 1);

    // Applications to a closed team are recorded but closed.
    await admin(`team-recruitment/${teamId}`, { status: "closed" });
    expectStatus(await register(submission("finder-closed-app", {
      rollNumberInput: { mode: "generated", studentNumber: "05" },
    })), 201);
    const closedReg = await registrationOf("finder-closed-app");
    expectStatus(await applyTo({ registrationId: closedReg.registrationId, teamId: String(teamId) }), 202);
    const closedApp = await applications.findOne({ registrationId: closedReg.registrationId });
    assert.equal(closedApp.status, "closed");
    await admin(`team-recruitment/${teamId}`, { status: "open" });
  });

  await t.test("verify, decide, approve joins the student and closes other applications", async () => {
    const applicant = await studentOf("finder-applicant");
    const application = await applications.findOne({ student: applicant, team: teamId });
    assert.equal(application.status, "pending_verification");

    // Approve before verification is refused.
    expectStatus(await approveApp(application._id), 409);
    expectStatus(await verify(application._id), 200);
    assert.equal((await applications.findOne({ _id: application._id })).status, "pending_decision");

    // A second application to another recruiting team (multi-apply allowed).
    expectStatus(await register(submission("finder-applicant-2", {
      rollNumberInput: { mode: "generated", studentNumber: "06" },
    })), 201);
    const otherLeader = await studentOf("finder-applicant-2");
    const otherTeam = await teams.findOne({ leader: otherLeader });
    await admin(`team-recruitment/${otherTeam._id}`, { status: "open" });
    expectStatus(await applyTo({
      registrationId: (await registrationOf("finder-applicant")).registrationId,
      teamId: String(otherTeam._id),
    }), 202);
    const applicantSecond = await applications.findOne({ student: applicant, team: otherTeam._id });
    assert.equal(applicantSecond.status, "pending_verification");

    // Reject path on the second application.
    expectStatus(await verify(applicantSecond._id), 200);
    expectStatus(await rejectApp(applicantSecond._id, { reason: "Not a fit" }), 200);
    assert.equal((await applications.findOne({ _id: applicantSecond._id })).status, "rejected");
    assert.equal(await notifications.countDocuments({ kind: "application_rejected", student: applicant }), 1);

    // Approve the first application — applicant joins target team.
    expectStatus(await approveApp(application._id), 200);
    const joined = await registrations.findOne({ _id: (await registrationOf("finder-applicant"))._id });
    assert.equal(joined.status, "registered");
    assert.equal(String(joined.team), String(teamId));
    assert.equal((await teams.findOne({ _id: teamId })).members.length, 3); // leader + member + applicant
    assert.equal(await teams.countDocuments({ members: applicant, status: "active" }), 1);
    // Joining closed every other outstanding application.
    const live = await applications.countDocuments({ student: applicant, status: { $in: ["pending_verification", "pending_decision"] } });
    assert.equal(live, 0);
    assert.equal(await notifications.countDocuments({ kind: "application_accepted", student: applicant }), 1);
    assert.equal(await notifications.countDocuments({ kind: "team_joined", student: applicant }), 1);
  });

  await t.test("concurrent approvals cannot exceed the sixth member slot", async () => {
    // Fill the target team to five members, then race two approvals for slot six.
    const fillLabels = [];
    for (let index = 0; ; index += 1) {
      const current = await teams.findOne({ _id: teamId });
      if (current.members.length >= 5) break;
      const label = `finder-fill-${index}`;
      fillLabels.push(label);
      expectStatus(await register(submission(label, {
        rollNumberInput: { mode: "generated", studentNumber: String(20 + index) },
      })), 201);
      const id = await studentOf(label);
      expectStatus(await manage(id, {
        kind: "participation", events: ["agentic-ai"],
        team: { mode: "join-team", teamCode },
      }), 200);
    }
    assert.equal((await teams.findOne({ _id: teamId })).members.length, 5);

    // Two awaiting applicants race for the final slot.
    const racers = [];
    for (const [index, label] of ["finder-race-a", "finder-race-b"].entries()) {
      expectStatus(await register(submission(label, {
        rollNumberInput: { mode: "generated", studentNumber: String(30 + index) },
      })), 201);
      const id = await studentOf(label);
      expectStatus(await manage(id, {
        kind: "participation", events: ["dsa-challenge"],
        confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"],
      }), 200);
      racers.push(id);
    }
    for (const id of racers) {
      const reg = await registrations.findOne({ student: id, event: "agentic-ai" });
      expectStatus(await applyTo({ registrationId: reg.registrationId, teamId: String(teamId) }), 202);
    }
    const pendingApps = await applications.find({ student: { $in: racers }, team: teamId, status: "pending_verification" }).toArray();
    assert.equal(pendingApps.length, 2);
    for (const app of pendingApps) expectStatus(await verify(app._id), 200);
    const results = await Promise.all(pendingApps.map((app) => approveApp(app._id)));
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    assert.equal((await teams.findOne({ _id: teamId })).members.length, 6);
    // The team is now full: the public listing hides it and new applications close.
    assert.ok(!(await findTeams()).some((team) => team.id === String(teamId)));
    const late = await registrations.findOne({ student: racers.find((id) => !pendingApps.some((app) => app.student.equals(id))), event: "agentic-ai" });
    if (late) {
      expectStatus(await applyTo({ registrationId: late.registrationId, teamId: String(teamId) }), 202);
      const lateApp = await applications.findOne({ registrationId: late.registrationId, team: teamId });
      assert.equal(lateApp.status, "closed");
    }
  });

  await t.test("member removal preserves the registration as awaiting_team and notifications track outreach", async () => {
    const team = await teams.findOne({ _id: teamId });
    const applicantId = await studentOf("finder-applicant");
    const removed = team.members.find((member) => !member.equals(team.leader) && !member.equals(applicantId));
    assert.ok(removed, "expected a removable member");
    const removedReg = await registrations.findOne({ student: removed, event: "agentic-ai" });
    expectStatus(await manage(team.leader, { kind: "remove-member", memberId: String(removed), confirm: true }), 200);
    const after = await registrations.findOne({ _id: removedReg._id });
    assert.equal(after.status, "awaiting_team");
    assert.equal(after.team, null);
    assert.equal(after.registrationId, removedReg.registrationId);
    assert.equal((await teams.findOne({ _id: teamId })).members.length, 5);
    const note = await notifications.findOne({ kind: "member_removed", student: removed });
    assert.ok(note, "member removal must create a manual notification");
    assert.match(note.note, /immediately/i);
    expectStatus(await admin(`notifications/${note._id}`, undefined, "PATCH"), 200);
    assert.equal((await notifications.findOne({ _id: note._id })).status, "completed");
  });

  // All events a student currently holds (non-cancelled), as public slugs.
  async function keptEvents(studentId) {
    const rows = await registrations.find({ student: studentId, status: { $ne: "cancelled" } }).toArray();
    return rows.map((row) => (row.event === "dsa" ? "dsa-challenge" : row.event));
  }
  async function awaitingStudent() {
    const row = await registrations.findOne({ event: "agentic-ai", status: "awaiting_team" });
    assert.ok(row, "expected at least one awaiting-team registration");
    return row.student;
  }
  // Registers a fresh student and moves them to awaiting_team. Used after the
  // departure cutoff, so the verified flow records an emergency override.
  async function makeAwaiting(label, studentNumber) {
    expectStatus(await register(submission(label, {
      rollNumberInput: { mode: "generated", studentNumber },
    })), 201);
    const id = await studentOf(label);
    expectStatus(await manage(id, {
      kind: "participation", events: [],
      confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"],
      emergency: { reason: "Isolated test fixture for the deadline boundary" },
    }), 200);
    const row = await registrations.findOne({ student: id, event: "agentic-ai" });
    assert.equal(row.status, "awaiting_team");
    return id;
  }

  await t.test("awaiting-team students can create a solo team and reactivate the same registration", async () => {
    const solo = await awaitingStudent();
    const soloReg = await registrations.findOne({ student: solo, event: "agentic-ai" });
    assert.equal(soloReg.status, "awaiting_team");
    assert.equal(soloReg.team, null);

    // Create a solo team through the verified management flow; other events kept.
    expectStatus(await manage(solo, {
      kind: "participation", events: await keptEvents(solo),
      team: { mode: "create-team", teamName: "Solo Voyager" },
    }), 200);
    const reactivated = await registrations.findOne({ _id: soloReg._id });
    assert.equal(reactivated.status, "registered");
    assert.equal(reactivated.registrationId, soloReg.registrationId);
    const soloTeam = await teams.findOne({ teamName: "Solo Voyager" });
    assert.equal(String(reactivated.team), String(soloTeam._id));
    assert.equal(soloTeam.members.length, 1);
    assert.equal(soloTeam.recruitmentStatus ?? "closed", "closed");
  });

  await t.test("departure and joining deadlines are enforced at the boundary", async () => {
    // Pick two students still registered on the target team.
    const teamed = await registrations.find({
      event: "agentic-ai", status: "registered", team: teamId, student: { $ne: leaderId },
    }).limit(2).toArray();
    assert.equal(teamed.length, 2, "expected two teamed students for boundary tests");

    // One millisecond before the departure cutoff: voluntary departure allowed.
    await setClock(departureCutoff - 1);
    const leaver = teamed[0].student;
    const leaverReg = await registrations.findOne({ _id: teamed[0]._id });
    expectStatus(await manage(leaver, {
      kind: "participation", events: (await keptEvents(leaver)).filter((event) => event !== "agentic-ai"),
      confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"],
    }), 200);
    const departed = await registrations.findOne({ _id: leaverReg._id });
    assert.equal(departed.status, "awaiting_team");
    assert.equal(departed.registrationId, leaverReg.registrationId);

    // At the exact departure cutoff, leaving is refused and nothing changes.
    await setClock(departureCutoff);
    const stuck = teamed[1].student;
    const stuckReg = await registrations.findOne({ _id: teamed[1]._id });
    const deniedLeave = await manage(stuck, {
      kind: "participation", events: (await keptEvents(stuck)).filter((event) => event !== "agentic-ai"),
      confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"],
    });
    expectStatus(deniedLeave, 409);
    assert.match(deniedLeave.message, /departure deadline/i);
    const stuckAfter = await registrations.findOne({ _id: stuckReg._id });
    assert.equal(stuckAfter.status, "registered");
    assert.equal(String(stuckAfter.team), String(teamId));

    // Prepare a pending_decision application before the joining cutoff.
    await setClock(joiningCutoff - 1);
    const lateId = await makeAwaiting("finder-deadline-a", "40");
    const lateReg = await registrations.findOne({ student: lateId, event: "agentic-ai" });
    // The main team is full; open recruitment on any other active team with room.
    const spare = await teams.findOne({
      status: "active", _id: { $ne: teamId }, "members.5": { $exists: false },
    });
    assert.ok(spare, "expected a second active team");
    expectStatus(await admin(`team-recruitment/${spare._id}`, { status: "open" }), 200);
    const openTeam = spare;
    expectStatus(await applyTo({ registrationId: lateReg.registrationId, teamId: String(openTeam._id) }), 202);
    let pendingApp = await applications.findOne({ student: lateId, team: openTeam._id, status: "pending_verification" });
    assert.ok(pendingApp, "expected a pending application before the deadline");
    expectStatus(await verify(pendingApp._id), 200);
    pendingApp = await applications.findOne({ _id: pendingApp._id });

    // Prepare the post-deadline applicant while registration is still open.
    const postId = await makeAwaiting("finder-deadline-b", "41");
    const postReg = await registrations.findOne({ student: postId, event: "agentic-ai" });

    // One millisecond before the joining cutoff, approval still succeeds.
    const approved = await approveApp(pendingApp._id);
    assert.equal(approved.status, 200, JSON.stringify(approved));
    assert.equal((await applications.findOne({ _id: pendingApp._id })).status, "accepted");

    // At the exact joining cutoff, new applications expire and approvals are refused.
    await setClock(joiningCutoff);
    expectStatus(await applyTo({ registrationId: postReg.registrationId, teamId: String(openTeam._id) }), 202);
    const expiredApp = await applications.findOne({ student: postId, team: openTeam._id });
    assert.equal(expiredApp.status, "expired");

    // A second pending application created before the cutoff cannot be approved after it.
    // (Reuse the rejected-path: create one now is impossible post-deadline, so verify
    // the deadline guard directly on a fresh pending_decision row inserted below.)
    const staleId = (await applications.insertOne({
      registrationId: postReg.registrationId, student: postId, team: openTeam._id,
      status: "pending_decision", verifiedBy: "test", verifiedAt: new Date(),
      createdAt: new Date(), updatedAt: new Date(),
    })).insertedId;
    const deniedApprove = await approveApp(staleId);
    assert.equal(deniedApprove.status, 409);
    assert.match(deniedApprove.message, /joining deadline|emergency/i);

    // Recruitment cannot be reopened without an emergency reason.
    const someTeam = await teams.findOne({ status: "active" });
    expectStatus(await admin(`team-recruitment/${someTeam._id}`, { status: "open" }), 409);
    expectStatus(await admin(`team-recruitment/${someTeam._id}`, {
      status: "open", emergency: { reason: "Organizer-approved late recruitment window" },
    }), 200);
    const reopened = await teams.findOne({ _id: someTeam._id });
    assert.equal(reopened.recruitmentStatus, "open");
    const emergencyAudit = await audits.findOne({ team: someTeam._id, reason: /late recruitment/i });
    assert.ok(emergencyAudit, "emergency override must be audited");
    await admin(`team-recruitment/${someTeam._id}`, { status: "closed" });

    // Restore clock for remaining tests.
    await setClock(departureCutoff - 1);
  });

  await t.test("configurable deadline extension is validated, audited, and respected", async () => {
    const current = (await admin("settings")).data;
    const next = structuredClone(current);
    next.deadlines = {
      registration: "2027-01-07T00:00",
      editing: "2027-01-07T00:00",
      departure: "2027-01-06T00:00",
      joining: "2027-01-07T00:00",
    };
    // Chronology violation: departure after joining is rejected.
    const bad = structuredClone(next);
    bad.deadlines.departure = "2027-01-08T00:00";
    expectStatus(await admin("settings", bad, "PUT"), 400);

    const before = await settingsAudits.countDocuments();
    expectStatus(await admin("settings", next, "PUT"), 200);
    assert.equal(await settingsAudits.countDocuments(), before + 1);
    const audit = await settingsAudits.findOne({ action: "Event deadlines updated" });
    assert.ok(audit.changes.length >= 1);
    assert.ok(audit.changes.every((change) => change.previous !== undefined && change.next !== undefined));

    // The extended joining deadline now permits recruitment past the old cutoff.
    await setClock(joiningCutoff + 60_000);
    const target = await teams.findOne({ status: "active" });
    assert.ok(target);
    expectStatus(await admin(`team-recruitment/${target._id}`, { status: "open" }), 200);
    await admin(`team-recruitment/${target._id}`, { status: "closed" });
    await setClock(departureCutoff - 1);

    // Restore defaults.
    const restore = structuredClone(current);
    restore.deadlines = current.deadlines;
    expectStatus(await admin("settings", restore, "PUT"), 200);
  });

  await t.test("admin metrics, application CSV export, and awaiting-team list stay consistent", async () => {
    const stats = (await admin("stats")).data;
    assert.equal(stats.awaitingTeam, await registrations.countDocuments({ event: "agentic-ai", status: "awaiting_team" }));
    assert.equal(stats.recruitingTeams, await teams.countDocuments({ status: "active", recruitmentStatus: "open" }));
    assert.equal(stats.pendingApplications, await applications.countDocuments({ status: { $in: ["pending_verification", "pending_decision"] } }));
    assert.ok(stats.fullTeams >= 0);
    assert.equal(stats.fullTeams, await teams.countDocuments({ status: "active", "members.5": { $exists: true } }));

    const awaiting = (await admin("awaiting-team")).data;
    assert.ok(awaiting.every((row) => row.registrationId && row.student !== null || row.student === null));
    assert.ok(awaiting.length >= 1);

    const csv = await admin("team-applications/export");
    assert.equal(csv.status, 200);
    assert.match(csv.csv, /"Registration ID"/);
    assert.match(csv.csv, /"Status"/);

    // Public endpoints require no auth and leak nothing extra.
    const publicFind = await fetch(`${base}/api/public/find-a-team`);
    assert.equal(publicFind.status, 200);
    expectStatus(await admin("team-applications", undefined, "GET", false), 401);
    expectStatus(await admin("awaiting-team", undefined, "GET", false), 401);
    expectStatus(await admin("notifications", undefined, "GET", false), 401);
  });
});

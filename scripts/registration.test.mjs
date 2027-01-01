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

const require = createRequire(import.meta.url);
const { MongoClient, ObjectId } = mongoose.mongo;
const mongoHost = process.env.GEEKATHON_TEST_MONGO_HOST ?? "127.0.0.1:27197";
assert.match(mongoHost, /^127\.0\.0\.1:\d+$/, "Use a loopback-only MongoDB replica set for registration tests.");
const databaseName = `geekathon_test_${randomUUID().replaceAll("-", "")}`;
const uri = `mongodb://${mongoHost}/${databaseName}?directConnection=true`;
const port = process.env.GEEKATHON_TEST_PORT ?? "32197";
const base = `http://127.0.0.1:${port}`;
const adminEmail = "admin@example.test";
const adminSecret = randomUUID();
const cutoff = Date.parse("2027-01-06T00:00:00+05:30");
const departureCutoff = Date.parse("2027-01-05T00:00:00+05:30");
const competitions = ["agentic-ai", "dsa-challenge", "english-speaking"];
const storedEvents = ["agentic-ai", "dsa", "english-speaking"];
const branches = [
  ["Computer Science and Engineering (CSE Core)", "0"],
  ["Artificial Intelligence (AI)", "5"],
  ["Data Science (DS)", "6"],
  ["Civil Engineering", null],
  ["Mechanical Engineering", "2"],
  ["Electrical Engineering", null],
];
const combinations = Array.from({ length: 7 }, (_, index) => competitions.filter((_, bit) => (index + 1) & (1 << bit)));
let requestNumber = 0;

function submission(label, overrides = {}) {
  return {
    fullName: "Test Student",
    email: `${label}@example.test`,
    phone: "9000000000",
    college: "MACET",
    course: "B.Tech",
    branch: branches[0][0],
    batch: "2023",
    semester: "1",
    rollNumberInput: { mode: "generated", studentNumber: "90" },
    competitions: ["dsa-challenge"],
    ...overrides,
  };
}

async function post(path, body) {
  const response = await fetch(`${base}/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `192.0.2.${++requestNumber}` },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  return { status: response.status, ...result };
}

const register = (body) => post("registration", body);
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

test("unified registration on an isolated MongoDB replica set", { timeout: 120_000 }, async (t) => {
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
  const settings = db.collection("eventsettings");
  await settings.insertOne({
    _id: "geekathon-2k27",
    events: Object.fromEntries(competitions.map((event) => [event, { registrationOpen: true }])),
  });
  await students.createIndex({ collegeKey: 1, rollNumber: 1 }, {
    unique: true, partialFilterExpression: { collegeKey: { $type: "string" } },
  });

  const clockDir = await mkdtemp(join(tmpdir(), "geekathon-registration-clock-"));
  const clockFile = join(clockDir, "time");
  const clockScript = join(clockDir, "clock.cjs");
  // Start just before the team departure cutoff so team changes remain allowed;
  // the editing-deadline boundary is exercised explicitly at the end.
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
    .setExpirationTime(Math.floor(Math.max(Date.now(), cutoff) / 1_000) + 300)
    .sign(new TextEncoder().encode(adminSecret));
  const headers = { Cookie: `geekathon_admin=${token}` };
  async function admin(path, body, method = body === undefined ? "GET" : "PATCH", authorized = true) {
    const response = await fetch(`${base}/api/admin/${path}`, {
      method,
      headers: { ...(authorized ? headers : {}), ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  }
  const manage = (id, action) => admin(`student-management/${id}`, action);
  const view = async (id) => (await admin(`student-management/${id}`)).data;
  const participation = (events, extra = {}) => ({ kind: "participation", events, ...extra });
  const requestChange = (registrationId, category, details = {}) => post("manage-registration", {
    registrationId, category, message: "Please review this change with the organizer.", ...details,
  });
  async function latestRequest(registrationId, category) {
    const queue = await admin("change-requests");
    expectStatus(queue, 200);
    return queue.data.find((row) => row.registrationId === registrationId && row.category === category && row.status === "pending");
  }
  const approve = (id, action, verified = true) => admin(`change-requests/${id}`, { decision: "applied", verified, action });
  assert.equal((await fetch(`${base}/api/admin/stats`, { headers })).status, 200, "The isolated app must accept the synthetic admin session before running registration tests.");

  for (const course of ["B.Tech", "Diploma"]) {
    for (const [branch, prefix] of branches) {
      await t.test(`${course}, ${branch}, all seven competition combinations`, async () => {
        for (const [index, selection] of combinations.entries()) {
          const id = `${course === "B.Tech" ? "btech" : "diploma"}-${branches.findIndex(([name]) => name === branch)}-${index}`;
          const digits = `0${index}`;
          const expected = prefix === null ? `${branch.slice(0, 2).toUpperCase()}-00${index}/23` : `${prefix}${digits}/23`;
          const result = await register(submission(id, {
            course, branch, semester: course === "Diploma" ? "6" : "8",
            competitions: selection,
            rollNumberInput: prefix === null ? { mode: "manual", rollNumber: expected.toLowerCase() } : { mode: "generated", studentNumber: digits },
            ...(selection.includes("agentic-ai") && { agentic: { mode: "create-team", teamName: `Team ${id}` } }),
          }));
          expectStatus(result, 201);
          assert.equal(result.data.rollNumber, expected);
          assert.deepEqual(result.data.registrations.map(({ event }) => event), selection);
          assert.ok(result.data.registrations.every(({ registrationId }) => /^GK27-[A-F0-9]{14}$/.test(registrationId)));
          assert.equal(Boolean(result.data.team), selection.includes("agentic-ai"));
        }
      });
    }
  }

  await t.test("validates modes, digits, courses, events, and the legacy endpoint", async () => {
    for (const invalid of [
      { rollNumberInput: { mode: "manual", rollNumber: "090/23" } },
      { rollNumberInput: { mode: "generated", studentNumber: "9" } },
      { rollNumberInput: { mode: "generated", studentNumber: "a9" } },
      { rollNumberInput: { mode: "generated", studentNumber: 90 } },
      { rollNumberInput: { mode: "generated", studentNumber: "90", rollNumber: "790/23" } },
      { rollNumber: "790/23" },
      { branch: "Civil Engineering" },
      { branch: "Civil Engineering", rollNumberInput: { mode: "manual", rollNumber: "---" } },
      { course: "Diploma", semester: "7" },
      { batch: "2022" },
      { competitions: [] },
      { competitions: ["dsa-challenge", "dsa-challenge"] },
      { competitions: ["agentic-ai"] },
      { agentic: { mode: "create-team", teamName: "Unexpected team" } },
    ]) expectStatus(await register(submission("invalid", invalid)), 400);
    const otherCollege = await register(submission("other-college", { college: "Example Institute", rollNumberInput: { mode: "manual", rollNumber: "001/23" } }));
    expectStatus(otherCollege, 201);
    const legacy = submission("legacy-api", { batch: "2026" });
    const [event] = legacy.competitions;
    delete legacy.competitions;
    delete legacy.rollNumberInput;
    expectStatus(await post("registration/individual", { ...legacy, event, rollNumber: "290/26" }), 400);
    const legacySuccess = await post("registration/individual", { ...legacy, event, rollNumber: "090/26" });
    expectStatus(legacySuccess, 201);
    assert.match(legacySuccess.data.registrationId, /^GK27-/);
    expectStatus(await register(submission("legacy-retry", { batch: "2026" })), 409);
  });

  await t.test("deduplicates concurrent requests and rejects identities that fail verification", async () => {
    const [generated, manual] = await Promise.all([
      register(submission("race-generated", { competitions: ["dsa-challenge", "english-speaking"] })),
      register(submission("race-manual", { branch: "Electrical Engineering", rollNumberInput: { mode: "manual", rollNumber: "090 - 23" }, competitions: ["dsa-challenge", "english-speaking"] })),
    ]);
    assert.deepEqual([generated.status, manual.status].sort(), [201, 409]);
    const duplicate = generated.status === 409 ? generated : manual;
    assert.match(duplicate.message, /Manage Registration/);
    assert.doesNotMatch(duplicate.message, /Arey Arrey Array|Itne Log\?/);
    assert.equal(await students.countDocuments({ collegeKey: "macet", course: "B.Tech", rollNumberKey: "09023" }), 1);
    const ai = { mode: "create-team", teamName: "Remaining event" };
    expectStatus(await register(submission("remaining", { competitions: ["agentic-ai", "dsa-challenge"], agentic: ai })), 409);
    assert.equal(await teams.countDocuments({ teamName: ai.teamName }), 0);
    expectStatus(await register(submission("remaining", { competitions: ["agentic-ai"], agentic: ai })), 409);
    const owner = await students.findOne({ collegeKey: "macet", course: "B.Tech", rollNumberKey: "09023" });
    expectStatus(await manage(owner._id, participation(competitions, { team: ai })), 200);
  });

  await t.test("preserves historical students, roll spelling, registrations, and team membership", async () => {
    const student = new ObjectId();
    const team = new ObjectId();
    await students.insertOne({ _id: student, fullName: "Historical Student", email: "historical@example.test", phone: "9000000000", branch: branches[0][0], rollNumber: "0 91/23", semesterOrYear: "Third year" });
    await teams.insertOne({ _id: team, teamName: "Historical team", teamCode: "LEGACY123", leader: student, members: [student], status: "active", createdAt: new Date() });
    await registrations.insertOne({ student, event: "agentic-ai", team, registrationId: "GK27-HISTORICAL", status: "registered", createdAt: new Date() });
    const historical = { rollNumberInput: { mode: "generated", studentNumber: "91" } };
    expectStatus(await register(submission("historical-alias", { ...historical, course: "Diploma", competitions: ["agentic-ai"], agentic: { mode: "create-team", teamName: "Duplicate" } })), 409);
    expectStatus(await register(submission("historical-new-event", historical)), 409);
    expectStatus(await manage(student, participation(["agentic-ai", "dsa-challenge"])), 200);
    assert.equal((await students.findOne({ _id: student })).rollNumber, "0 91/23");
    assert.equal((await registrations.findOne({ event: "dsa", student })).rollNumber, "0 91/23");
    assert.equal((await teams.findOne({ _id: team })).teamCode, "LEGACY123");

    const known = new ObjectId();
    await students.insertOne({ _id: known, fullName: "Historical B.Tech Student", email: "known@example.test", phone: "9000000000", college: "M.A.C.E.T.", collegeKey: "m a c e t", branch: branches[0][0], rollNumber: "092/23" });
    await registrations.insertOne({ student: known, event: "dsa", registrationId: "GK27-KNOWN", academics: { course: "B.Tech" }, createdAt: new Date() });
    const knownRoll = { rollNumberInput: { mode: "generated", studentNumber: "92" } };
    expectStatus(await register(submission("known-duplicate", knownRoll)), 409);
    expectStatus(await register(submission("known-diploma", { ...knownRoll, course: "Diploma" })), 201);
  });

  await t.test("lets verified returning students add remaining competitions without duplicating records", async () => {
    const storedEvent = (slug) => storedEvents[competitions.indexOf(slug)];
    const agenticFor = (event, index) => event === "agentic-ai"
      ? { agentic: { mode: "create-team", teamName: `Pair Crew ${index}` } } : {};
    const pairs = [
      ["dsa-challenge", "english-speaking"], ["dsa-challenge", "agentic-ai"],
      ["english-speaking", "dsa-challenge"], ["english-speaking", "agentic-ai"],
      ["agentic-ai", "dsa-challenge"], ["agentic-ai", "english-speaking"],
    ];
    for (const [index, [first, second]] of pairs.entries()) {
      const label = `returning-${index}`;
      const digits = String(10 + index);
      const roll = { rollNumberInput: { mode: "generated", studentNumber: digits } };
      expectStatus(await register(submission(label, { ...roll, competitions: [first], ...agenticFor(first, index) })), 201);
      const extra = await register(submission(label, {
        ...roll, competitions: [second], ...agenticFor(second, index), fullName: "Ignored Name Change",
      }));
      expectStatus(extra, 201);
      assert.equal(extra.data.matchedExisting, true);
      assert.equal(extra.data.fullName, "Test Student");
      assert.equal(await students.countDocuments({ email: `${label}@example.test` }), 1);
      const student = await students.findOne({ email: `${label}@example.test` });
      assert.equal(student.fullName, "Test Student");
      const active = await registrations.find({ student: student._id, status: { $ne: "cancelled" } }).toArray();
      assert.deepEqual(active.map((row) => row.event).sort(), [storedEvent(first), storedEvent(second)].sort());
      assert.equal(new Set(active.map((row) => row.registrationId)).size, 2);
      assert.ok(active.every((row) => row.rollNumber === `0${digits}/23`));
    }

    const first = await students.findOne({ email: "returning-0@example.test" });
    const english = await registrations.findOne({ student: first._id, event: "english-speaking" });
    expectStatus(await manage(first._id, participation(["dsa-challenge"], {
      confirmWithdrawal: true, expectedWithdrawals: ["english-speaking"],
    })), 200);
    assert.equal((await registrations.findOne({ _id: english._id })).status, "cancelled");
    const rejoin = await register(submission("returning-0", {
      rollNumberInput: { mode: "generated", studentNumber: "10" }, competitions: ["english-speaking"],
    }));
    expectStatus(rejoin, 201);
    assert.equal(rejoin.data.matchedExisting, true);
    assert.equal(rejoin.data.registrations[0].registrationId, english.registrationId);
    assert.equal((await registrations.findOne({ _id: english._id })).status, "registered");

    expectStatus(await register(submission("returning-0", {
      rollNumberInput: { mode: "generated", studentNumber: "10" }, competitions: ["agentic-ai"],
      agentic: { mode: "create-team", teamName: "Third Event Crew" },
    })), 201);
    assert.equal(await registrations.countDocuments({ student: first._id, status: { $ne: "cancelled" } }), 3);

    const duplicate = await register(submission("returning-1", {
      rollNumberInput: { mode: "generated", studentNumber: "11" }, competitions: ["dsa-challenge"],
    }));
    expectStatus(duplicate, 409);
    assert.match(duplicate.message, /already have an active registration.*Arey Arrey Array/);
    for (const mismatch of [
      { phone: "9000000001" },
      { email: "returning-1-impersonator@example.test" },
      { rollNumberInput: { mode: "generated", studentNumber: "12" } },
    ]) {
      expectStatus(await register(submission("returning-1", {
        rollNumberInput: { mode: "generated", studentNumber: "11" }, competitions: ["english-speaking"], ...mismatch,
      })), 409);
    }
    const concurrent = await Promise.all([0, 1].map(() => register(submission("returning-1", {
      rollNumberInput: { mode: "generated", studentNumber: "11" }, competitions: ["english-speaking"],
    }))));
    assert.deepEqual(concurrent.map((result) => result.status).sort(), [201, 409]);
    assert.equal(await registrations.countDocuments({
      student: (await students.findOne({ email: "returning-1@example.test" }))._id, event: "english-speaking",
    }), 1);

    const legacy = new ObjectId();
    await students.insertOne({
      _id: legacy, fullName: "Legacy Returnee", email: "legacy-returnee@example.test", phone: "9000000000",
      college: "MACET", branch: branches[0][0], rollNumber: "020/23",
    });
    await registrations.insertOne({
      student: legacy, event: "dsa", registrationId: "GK27-LEGACY-RETURN", status: "registered",
      rollNumber: "020/23", academics: { course: "B.Tech", branch: branches[0][0], batch: "2023", semester: "5" },
      createdAt: new Date(),
    });
    const legacyJoin = await register(submission("legacy-returnee", {
      rollNumberInput: { mode: "generated", studentNumber: "20" }, competitions: ["english-speaking"],
    }));
    expectStatus(legacyJoin, 201);
    assert.equal(legacyJoin.data.matchedExisting, true);
    const legacyRow = await registrations.findOne({ student: legacy, event: "english-speaking" });
    assert.equal(legacyRow.rollNumber, "020/23");
    assert.equal(legacyRow.academics.course, "B.Tech");
    assert.equal(await students.countDocuments({ email: "legacy-returnee@example.test" }), 1);

    const teamed = await students.findOne({ email: "returning-2@example.test" });
    await teams.insertOne({
      teamName: "Unlinked Crew", teamCode: "UNLINKED1", leader: teamed._id, members: [teamed._id],
      status: "active", createdAt: new Date(),
    });
    const teamedAttempt = () => register(submission("returning-2", {
      rollNumberInput: { mode: "generated", studentNumber: "12" }, competitions: ["agentic-ai"],
      agentic: { mode: "create-team", teamName: "Should Not Create" },
    }));
    expectStatus(await teamedAttempt(), 409);
    assert.match((await teamedAttempt()).message, /already belong to a team/);
  });

  await t.test("joins teams, limits concurrent membership, and rolls back failed writes", async () => {
    const team = await teams.findOne({ teamName: "Remaining event" });
    const join = (index, events = ["agentic-ai"]) => register(submission(`member-${index}`, {
      rollNumberInput: { mode: "generated", studentNumber: String(index) },
      competitions: events,
      agentic: { mode: "join-team", teamCode: team.teamCode.toLowerCase() },
    }));
    await db.command({ collMod: "registrations", validator: { event: { $ne: "dsa" } }, validationLevel: "strict" });
    try {
      expectStatus(await join(79, ["agentic-ai", "dsa-challenge"]), 503);
      assert.equal(await students.countDocuments({ email: "member-79@example.test" }), 0);
      assert.equal((await teams.findOne({ _id: team._id })).members.length, 1);
      assert.equal(await registrations.countDocuments({ team: team._id }), 1);
    } finally {
      await db.command({ collMod: "registrations", validator: {} });
    }
    const results = await Promise.all(Array.from({ length: 6 }, (_, index) => join(80 + index, ["agentic-ai", "english-speaking"])));
    assert.equal(results.filter(({ status }) => status === 201).length, 5);
    assert.equal(results.filter(({ status, message }) => status === 409 && /six members/.test(message)).length, 1);
    assert.equal((await teams.findOne({ _id: team._id })).members.length, 6);
    assert.equal(await students.countDocuments({ email: /^member-8[0-5]@/ }), 5);
    assert.ok(results.filter(({ status }) => status === 201).every(({ data }) => data.team.teamCode === team.teamCode));
  });

  await t.test("blocks closed competitions and preserves admin counts, filters, and CSV", async () => {
    await settings.updateOne({ _id: "geekathon-2k27" }, { $set: { "events.english-speaking.registrationOpen": false } });
    const result = await register(submission("closed", { competitions: ["dsa-challenge", "english-speaking"], batch: "2025" }));
    expectStatus(result, 409);
    assert.match(result.message, /Itne Log\?.*closed/);
    assert.equal(await students.countDocuments({ email: "closed@example.test" }), 0);
    assert.equal((await fetch(`${base}/api/admin/stats`)).status, 401);
    const stats = (await (await fetch(`${base}/api/admin/stats`, { headers })).json()).data;
    assert.equal(stats.uniqueParticipants, (await registrations.distinct("student")).length);
    assert.equal(stats.totalRegistrations, await registrations.countDocuments());
    assert.equal(stats.totalTeams, await teams.countDocuments());
    for (const [index, metric] of ["agenticParticipants", "dsaRegistrations", "englishRegistrations"].entries()) {
      assert.equal(stats[metric], await registrations.countDocuments({ event: storedEvents[index] }));
    }
    const filters = new URLSearchParams({ course: "Diploma", branch: branches[0][0], batch: "2023", semester: "Semester 6", event: "dsa-challenge" });
    const rows = (await (await fetch(`${base}/api/admin/registrations?${filters}`, { headers })).json()).data;
    assert.equal(rows.length, 4);
    assert.ok(rows.every(({ student }) => student.rollNumber.startsWith("00") && student.course === "Diploma"));
    const csv = await (await fetch(`${base}/api/admin/registrations/export?${filters}`, { headers })).text();
    assert.match(csv, /"Roll number".*"Course","Batch"/);
    assert.match(csv, /"Arey Arrey Array"/);
    assert.ok(rows.every(({ student }) => csv.includes(`"${student.rollNumber}"`)));
    const allCsv = await (await fetch(`${base}/api/admin/registrations/export`, { headers })).text();
    for (const name of ["Skill Issue?", "Arey Arrey Array", "Itne Log?"]) assert.ok(allCsv.includes(`"${name}"`));
  });

  await t.test("validates and publishes launch settings without changing legacy settings or registrations", async () => {
    const id = { _id: "geekathon-2k27" };
    await settings.updateOne(id, { $set: {
      dates: "Legacy festival date label",
      datesConfirmed: false,
      "events.dsa-challenge.dates": "Legacy competition date label",
    } });
    const settingsUrl = `${base}/api/admin/settings`;
    const loadPublic = async () => (await (await fetch(`${base}/api/public/settings`)).json()).data;
    const current = (await (await fetch(settingsUrl, { headers })).json()).data;
    assert.equal(current.dates, "7th & 9th January 2027");
    assert.equal(current.events["english-speaking"].registrationOpen, false);
    assert.equal(current.showcase.themes.length, 10);
    assert.equal(current.showcase.criteria.reduce((sum, { weight }) => sum + weight, 0), 100);

    const next = structuredClone(current);
    next.eventDates = ["2027-01-08", "2027-01-10"];
    next.venue = "Isolated test venue";
    next.registrationDeadline = "2027-01-06T17:30";
    next.schedule = "Isolated schedule note";
    next.events["dsa-challenge"].date = "2027-01-08";
    next.events["dsa-challenge"].startTime = "10:00";
    next.events["dsa-challenge"].endTime = "11:30";
    next.showcase.themes.push("Isolated test theme");
    next.showcase.prizeDescriptions[0] = "Isolated test prize";
    const save = (values, session = headers) => fetch(settingsUrl, {
      method: "PUT",
      headers: { ...session, "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    assert.equal((await save(next, {})).status, 401);
    for (const change of [
      (draft) => { draft.eventDates.reverse(); },
      (draft) => { draft.events["dsa-challenge"].date = "2027-01-09"; },
      (draft) => { draft.events["dsa-challenge"].endTime = "09:00"; },
      (draft) => { draft.showcase.criteria[0].weight = 29; },
    ]) {
      const invalid = structuredClone(next);
      change(invalid);
      assert.equal((await save(invalid)).status, 400);
    }

    const counts = await Promise.all([students.countDocuments(), registrations.countDocuments(), teams.countDocuments()]);
    const draft = await save(next);
    assert.equal(draft.status, 200, await draft.text());
    const publicDraft = await loadPublic();
    assert.equal(publicDraft.dates, "8th & 10th January 2027");
    assert.equal(publicDraft.events["dsa-challenge"].date, "");
    assert.equal(publicDraft.schedule, "");

    const published = await save({ ...next, schedulePublished: true });
    assert.equal(published.status, 200, await published.text());
    const publicSettings = await loadPublic();
    assert.equal(publicSettings.venue, next.venue);
    assert.equal(publicSettings.registrationDeadline, next.registrationDeadline);
    assert.equal(publicSettings.schedule, next.schedule);
    assert.equal(publicSettings.events["dsa-challenge"].date, next.eventDates[0]);
    assert.equal(publicSettings.events["dsa-challenge"].endTime, "11:30");
    assert.equal(publicSettings.events["english-speaking"].registrationOpen, false);
    assert.equal(publicSettings.showcase.themes.at(-1), "Isolated test theme");
    assert.equal(publicSettings.showcase.prizeDescriptions[0], "Isolated test prize");
    assert.match(await (await fetch(`${base}/schedule`)).text(), /Isolated test venue/);
    assert.equal(await db.collection("announcements").countDocuments(), 0);
    const stored = await settings.findOne(id);
    assert.equal(stored.dates, "Legacy festival date label");
    assert.equal(stored.datesConfirmed, false);
    assert.equal(stored.events["dsa-challenge"].dates, "Legacy competition date label");
    assert.deepEqual(await Promise.all([students.countDocuments(), registrations.countDocuments(), teams.countDocuments()]), counts);
  });

  await t.test("displays current branding for published historical content without rewriting it", async () => {
    const announcements = db.collection("announcements");
    const problems = db.collection("problemstatements");
    const [announcement, problem] = await Promise.all([
      announcements.insertOne({
        title: "Agentic AI Project Showcase update",
        body: "Explore Arey Arrey Array — DSA Coding Challenge and English Speaking Competition.",
        published: true,
      }),
      problems.insertOne({
        title: "Agentic AI Project Showcase brief",
        description: "Build a working project.",
        category: "Agentic AI Project Showcase",
        published: true,
      }),
    ]);
    const read = async (resource) => (await (await fetch(`${base}/api/public/${resource}`)).json()).data;
    const [publicAnnouncements, publicProblems] = await Promise.all([read("announcements"), read("problem-statements")]);
    assert.equal(publicAnnouncements[0].title, "Skill Issue? update");
    assert.equal(publicAnnouncements[0].body, "Explore Arey Arrey Array — DSA Coding Challenge and Itne Log?");
    assert.equal(publicProblems[0].category, "Skill Issue?");
    assert.equal((await announcements.findOne({ _id: announcement.insertedId })).title, "Agentic AI Project Showcase update");
    assert.equal((await problems.findOne({ _id: problem.insertedId })).category, "Agentic AI Project Showcase");
  });

  const managementStudent = (email) => students.findOne({ email: `${email}@example.test` });
  const activeEvents = (record) => record.participation.filter((row) => row.status === "registered").map((row) => row.event).sort();
  let owner;
  let reference;
  let ownerTeam;
  let member;

  await t.test("submits opaque requests, rejects anonymous access and applies the verified student's third event once", async () => {
    await settings.updateOne({ _id: "geekathon-2k27" }, { $set: { "events.english-speaking.registrationOpen": true } });
    const created = await register(submission("management-owner", {
      rollNumberInput: { mode: "generated", studentNumber: "93" }, competitions: ["dsa-challenge", "english-speaking"],
    }));
    expectStatus(created, 201);
    owner = (await managementStudent("management-owner"))._id;
    reference = created.data.registrations[0].registrationId;
    const before = await registrations.find({ student: owner }).toArray();
    const unknown = await requestChange("GK27-NO-RECORD", "participation", { requestedEvents: competitions });
    const known = await requestChange(reference, "participation", { requestedEvents: competitions });
    expectStatus(known, 202);
    assert.deepEqual(known, unknown);
    assert.deepEqual(known, { status: 202, success: true, data: null });
    assert.deepEqual(await registrations.find({ student: owner }).toArray(), before);
    const publicClock = (await (await fetch(`${base}/api/manage-registration?registrationId=${reference}`)).json()).data;
    assert.deepEqual(publicClock, {
      serverNow: departureCutoff - 1, registrationCutoff: cutoff, editingCutoff: cutoff,
      departureCutoff, joiningCutoff: cutoff,
      registrationOpen: true, editingOpen: true, departureOpen: true, joiningOpen: true,
    });
    expectStatus(await admin(`student-management/${owner}`, undefined, "GET", false), 401);
    expectStatus(await admin(`student-management/${owner}`, participation([]), "PATCH", false), 401);
    expectStatus(await admin("change-requests", undefined, "GET", false), 401);
    const request = await latestRequest(reference, "participation");
    expectStatus(await approve(request.id, participation(competitions), false), 400);
    expectStatus(await approve(request.id, { ...participation(competitions), studentId: new ObjectId().toString() }), 400);
    const action = participation(competitions, { team: { mode: "create-team", teamName: "Prototype Crew" } });
    const concurrent = await Promise.all([approve(request.id, action), approve(request.id, action)]);
    assert.deepEqual(concurrent.map((result) => result.status).sort(), [200, 409]);
    assert.deepEqual(activeEvents(await view(owner)), [...competitions].sort());
    ownerTeam = await teams.findOne({ teamName: "Prototype Crew" });
    for (const original of before) assert.deepEqual(await registrations.findOne({ _id: original._id }), original);
    assert.equal((await view(owner)).history.filter(({ action }) => action === "Verified registration request completed").length, 1);
  });

  await t.test("withdraws one or all events without deleting records and reactivates the same registration IDs", async () => {
    const before = await registrations.find({ student: owner }).toArray();
    const ids = before.map((row) => row._id.toString()).sort();
    const one = participation(["agentic-ai", "english-speaking"], { confirmWithdrawal: true, expectedWithdrawals: ["dsa-challenge"] });
    expectStatus(await requestChange(reference, "participation", { requestedEvents: one.events }), 202);
    const request = await latestRequest(reference, "participation");
    expectStatus(await approve(request.id, { ...one, confirmWithdrawal: false }), 400);
    expectStatus(await approve(request.id, { ...one, expectedWithdrawals: ["english-speaking"] }), 409);
    expectStatus(await approve(request.id, one), 200);
    const dsa = before.find((row) => row.event === "dsa");
    assert.equal((await registrations.findOne({ _id: dsa._id })).status, "cancelled");
    assert.deepEqual(await registrations.findOne({ _id: before.find((row) => row.event === "english-speaking")._id }),
      before.find((row) => row.event === "english-speaking"));

    expectStatus(await requestChange(reference, "participation", { requestedEvents: [] }), 202);
    const all = await latestRequest(reference, "participation");
    expectStatus(await approve(all.id, participation([], { confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai", "english-speaking"] })), 200);
    // The Skill Issue? row is preserved as awaiting_team; every other row cancels.
    const withdrawnRows = await registrations.find({ student: owner }).toArray();
    assert.ok(withdrawnRows.every((row) => row.status === "cancelled" ||
      (row.event === "agentic-ai" && row.status === "awaiting_team")));
    assert.ok(await students.findOne({ _id: owner }));
    const retired = await teams.findOne({ _id: ownerTeam._id });
    assert.equal(retired.status, "cancelled");
    assert.equal(retired.teamCode, ownerTeam.teamCode);
    assert.deepEqual(retired.createdAt, ownerTeam.createdAt);
    assert.deepEqual(retired.formerMembers, [owner]);
    const awaiting = await registrations.findOne({ student: owner, event: "agentic-ai" });
    assert.equal(awaiting.status, "awaiting_team");
    assert.equal(awaiting.team, null);
    assert.equal(awaiting.registrationId, before.find((row) => row.event === "agentic-ai").registrationId);
    expectStatus(await requestChange(reference, "participation", { requestedEvents: competitions }), 202);
    const rejoin = await latestRequest(reference, "participation");
    expectStatus(await approve(rejoin.id, participation(competitions, { team: { mode: "create-team", teamName: "Second Prototype Crew" } })), 200);
    const after = await registrations.find({ student: owner }).toArray();
    assert.deepEqual(after.map((row) => row._id.toString()).sort(), ids);
    for (const row of after) {
      const original = before.find((entry) => entry._id.equals(row._id));
      assert.equal(row.registrationId, original.registrationId);
      assert.deepEqual(row.createdAt, original.createdAt);
    }
    ownerTeam = await teams.findOne({ teamName: "Second Prototype Crew" });
  });

  await t.test("shares reviewed personal changes across events and rejects another student's roll number", async () => {
    const { id, rollNumber, ...profile } = (await view(owner)).profile;
    assert.equal(id, String(owner));
    assert.equal(rollNumber, "093/23");
    const update = {
      kind: "profile",
      profile: { ...profile, fullName: "Updated Participant", phone: "9876543210", semester: "2", rollNumberInput: { mode: "generated", studentNumber: "94" } },
    };
    expectStatus(await requestChange(reference, "profile"), 202);
    const request = await latestRequest(reference, "profile");
    expectStatus(await approve(request.id, { ...update, profile: { ...update.profile, rollNumberInput: { mode: "generated", studentNumber: "90" } } }), 409);
    assert.equal((await view(owner)).profile.rollNumber, "093/23");
    expectStatus(await approve(request.id, update), 200);
    const active = (await admin("registrations?q=9876543210&status=registered")).data;
    assert.equal(active.length, 3);
    assert.ok(active.every(({ student }) => student.fullName === update.profile.fullName && student.rollNumber === "094/23" && student.semester === "2"));
    const audit = await db.collection("registrationaudits").findOne({ student: owner, action: "Student details updated" });
    assert.ok(audit.fields.includes("rollNumber"));
    assert.ok(!JSON.stringify(audit).includes("9876543210"));
  });

  await t.test("enforces team authority, consent and leadership transfer and safely switches active teams", async () => {
    const created = await register(submission("management-member", {
      rollNumberInput: { mode: "generated", studentNumber: "95" }, competitions: ["dsa-challenge"],
    }));
    expectStatus(created, 201);
    member = (await managementStudent("management-member"))._id;
    const add = { kind: "add-member", memberId: member.toString(), consentConfirmed: true };
    expectStatus(await manage(owner, { ...add, consentConfirmed: false }), 400);
    expectStatus(await requestChange(reference, "team"), 202);
    const invite = await latestRequest(reference, "team");
    expectStatus(await approve(invite.id, add), 200);
    assert.equal((await view(owner)).team.members.length, 2);
    assert.equal((await view(member)).team.code, ownerTeam.teamCode);
    const memberReference = created.data.registrations[0].registrationId;
    expectStatus(await requestChange(memberReference, "team"), 202);
    const unauthorized = await latestRequest(memberReference, "team");
    expectStatus(await approve(unauthorized.id, { kind: "rename-team", teamName: "Unauthorized rename" }), 403);
    assert.equal((await view(owner)).team.name, ownerTeam.teamName);
    expectStatus(await manage(member, { kind: "rename-team", teamName: "Official Geeky MACET" }), 400);
    expectStatus(await manage(member, { kind: "rename-team", teamName: "Admin approved rename" }), 200);
    expectStatus(await requestChange(reference, "team"), 202);
    const rename = await latestRequest(reference, "team");
    expectStatus(await approve(rename.id, { kind: "rename-team", teamName: "Leader approved rename" }), 200);
    assert.equal((await view(owner)).team.code, ownerTeam.teamCode);
    expectStatus(await manage(owner, participation(["dsa-challenge", "english-speaking"], { confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"] })), 409);
    expectStatus(await manage(owner, { kind: "transfer-leadership", memberId: String(member) }), 200);
    const joined = await register(submission("management-second-team", {
      rollNumberInput: { mode: "generated", studentNumber: "96" }, competitions: ["agentic-ai"],
      agentic: { mode: "create-team", teamName: "External Prototypes" },
    }));
    expectStatus(joined, 201);
    const competingCode = joined.data.team.teamCode;
    expectStatus(await manage(owner, participation(competitions, { team: { mode: "join-team", teamCode: competingCode } })), 200);
    assert.equal((await view(owner)).team.code, competingCode);
    assert.equal((await teams.findOne({ _id: ownerTeam._id })).members.length, 1);
    assert.equal(await teams.countDocuments({ members: owner, status: "active" }), 1);
    const newLeader = (await managementStudent("management-second-team"))._id;
    expectStatus(await manage(newLeader, { kind: "remove-member", memberId: String(owner), confirm: true }), 200);
    const after = await view(owner);
    assert.equal(after.team, null);
    assert.deepEqual(activeEvents(after), ["dsa-challenge", "english-speaking"]);
  });

  await t.test("serializes concurrent additions to a team and keeps the legacy withdrawal route non-destructive", async () => {
    const team = await teams.findOne({ teamName: "External Prototypes" });
    const entrants = await Promise.all(Array.from({ length: 6 }, async (_, index) => {
      const name = `managed-capacity-${index}`;
      expectStatus(await register(submission(name, {
        college: "Local Test Institute", rollNumberInput: { mode: "manual", rollNumber: `QA-${index}` },
      })), 201);
      return (await managementStudent(name))._id;
    }));
    const attempts = await Promise.all(entrants.map((id) => manage(id, participation(["dsa-challenge", "agentic-ai"], {
      team: { mode: "join-team", teamCode: team.teamCode },
    }))));
    assert.equal(attempts.filter((result) => result.status === 200).length, 5);
    assert.equal(attempts.filter((result) => result.status === 409 && /six members/i.test(result.message)).length, 1);
    assert.equal((await teams.findOne({ _id: team._id })).members.length, 6);
    const leader = await registrations.findOne({ student: team.leader, event: "agentic-ai" });
    expectStatus(await admin(`registrations/${leader._id}`, undefined, "DELETE"), 409);
    const activeMember = await registrations.findOne({ student: { $in: entrants }, event: "agentic-ai" });
    expectStatus(await admin(`registrations/${activeMember._id}`, undefined, "DELETE"), 200);
    assert.equal((await registrations.findOne({ _id: activeMember._id })).status, "cancelled");
    assert.equal((await registrations.findOne({ _id: activeMember._id })).registrationId, activeMember.registrationId);
    assert.ok(await students.findOne({ _id: activeMember.student }));
    assert.equal((await teams.findOne({ _id: team._id })).members.length, 5);
  });

  await t.test("applies the midnight IST cutoff server-side while keeping new registrations and historical records available", async () => {
    expectStatus(await requestChange(reference, "participation", { requestedEvents: [] }), 202);
    const pending = await latestRequest(reference, "participation");
    const prior = (await view(owner)).participation;
    await writeFile(clockFile, String(cutoff));
    await delay(150);
    const clock = (await (await fetch(`${base}/api/manage-registration`)).json()).data;
    assert.deepEqual(clock, {
      serverNow: cutoff, registrationCutoff: cutoff, editingCutoff: cutoff,
      departureCutoff, joiningCutoff: cutoff,
      registrationOpen: false, editingOpen: false, departureOpen: false, joiningOpen: false,
    });
    expectStatus(await requestChange(reference, "profile"), 409);
    assert.deepEqual((await view(owner)).participation, prior);
    expectStatus(await approve(pending.id, participation([], {
      confirmWithdrawal: true, expectedWithdrawals: ["dsa-challenge", "english-speaking"],
    })), 200);
    assert.ok((await view(owner)).participation.every((row) => row.status === "cancelled"));
    expectStatus(await requestChange(reference, "review"), 202);
    expectStatus(await approve((await latestRequest(reference, "review")).id), 200);
    // With default deadlines the registration cutoff matches the editing cutoff,
    // so new registrations are closed at exactly this instant.
    const newRegistration = await register(submission("new-after-editing-cutoff", {
      rollNumberInput: { mode: "generated", studentNumber: "97" },
    }));
    expectStatus(newRegistration, 409);
    assert.match(newRegistration.message, /Registration closed/);
    const exportCsv = await (await fetch(`${base}/api/admin/registrations/export?status=cancelled`, { headers })).text();
    assert.match(exportCsv, /"Withdrawn"/);
    assert.doesNotMatch(exportCsv, /"Active"/);
    const stats = (await admin("stats")).data;
    assert.equal(stats.totalRegistrations, await registrations.countDocuments({ status: { $ne: "cancelled" } }));
    assert.equal(stats.withdrawnRegistrations, await registrations.countDocuments({ status: "cancelled" }));
    assert.equal(stats.cancelledTeams, await teams.countDocuments({ status: "cancelled" }));
    for (let index = 0; index < 13; index += 1) {
      const response = await fetch(`${base}/api/manage-registration`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.8" },
        body: JSON.stringify({ registrationId: "GK27-NO-RECORD", category: "review", message: "Please review my registration." }),
      });
      assert.equal(response.status, index < 12 ? 202 : 429);
    }
  });
});

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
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

  const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", port], {
    env: { ...process.env, MONGODB_URI: uri, ADMIN_EMAIL: adminEmail, JWT_SECRET: adminSecret },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  t.after(() => server.kill());
  let logs = "";
  server.stdout.on("data", (data) => { logs += data; });
  server.stderr.on("data", (data) => { logs += data; });
  await waitForApp(server, () => logs);
  const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setSubject(adminEmail).setIssuer("geekathon-2k27").setAudience("geekathon-admin").setExpirationTime("5m")
    .sign(new TextEncoder().encode(adminSecret));
  const headers = { Cookie: `geekathon_admin=${token}` };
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

  await t.test("deduplicates across modes and concurrent requests and allows other events", async () => {
    const [generated, manual] = await Promise.all([
      register(submission("race-generated", { competitions: ["dsa-challenge", "english-speaking"] })),
      register(submission("race-manual", { branch: "Electrical Engineering", rollNumberInput: { mode: "manual", rollNumber: "090 - 23" }, competitions: ["dsa-challenge", "english-speaking"] })),
    ]);
    assert.deepEqual([generated.status, manual.status].sort(), [201, 409]);
    const duplicate = generated.status === 409 ? generated : manual;
    assert.match(duplicate.message, /Arey Arrey Array.*Itne Log\?/);
    assert.equal(await students.countDocuments({ collegeKey: "macet", course: "B.Tech", rollNumberKey: "09023" }), 1);
    const ai = { mode: "create-team", teamName: "Remaining event" };
    expectStatus(await register(submission("remaining", { competitions: ["agentic-ai", "dsa-challenge"], agentic: ai })), 409);
    assert.equal(await teams.countDocuments({ teamName: ai.teamName }), 0);
    expectStatus(await register(submission("remaining", { competitions: ["agentic-ai"], agentic: ai })), 201);
  });

  await t.test("preserves historical students, roll spelling, registrations, and team membership", async () => {
    const student = new ObjectId();
    const team = new ObjectId();
    await students.insertOne({ _id: student, fullName: "Historical Student", email: "historical@example.test", phone: "9000000000", branch: branches[0][0], rollNumber: "0 91/23", semesterOrYear: "Third year" });
    await teams.insertOne({ _id: team, teamName: "Historical team", teamCode: "LEGACY123", leader: student, members: [student], status: "active", createdAt: new Date() });
    await registrations.insertOne({ student, event: "agentic-ai", team, registrationId: "GK27-HISTORICAL", status: "registered", createdAt: new Date() });
    const historical = { rollNumberInput: { mode: "generated", studentNumber: "91" } };
    expectStatus(await register(submission("historical-alias", { ...historical, course: "Diploma", competitions: ["agentic-ai"], agentic: { mode: "create-team", teamName: "Duplicate" } })), 409);
    expectStatus(await register(submission("historical-new-event", historical)), 201);
    assert.equal((await students.findOne({ _id: student })).rollNumber, "0 91/23");
    assert.equal((await registrations.findOne({ event: "dsa", student })).rollNumber, "091/23");
    assert.equal((await teams.findOne({ _id: team })).teamCode, "LEGACY123");

    const known = new ObjectId();
    await students.insertOne({ _id: known, fullName: "Historical B.Tech Student", email: "known@example.test", phone: "9000000000", college: "M.A.C.E.T.", collegeKey: "m a c e t", branch: branches[0][0], rollNumber: "092/23" });
    await registrations.insertOne({ student: known, event: "dsa", registrationId: "GK27-KNOWN", academics: { course: "B.Tech" }, createdAt: new Date() });
    const knownRoll = { rollNumberInput: { mode: "generated", studentNumber: "92" } };
    expectStatus(await register(submission("known-duplicate", knownRoll)), 409);
    expectStatus(await register(submission("known-diploma", { ...knownRoll, course: "Diploma" })), 201);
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
});

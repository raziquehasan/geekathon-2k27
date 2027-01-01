import { randomBytes } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import connectDB from "@/lib/mongodb";
import Student from "@/models/Student";
import Registration, { type StoredAcademicDetails, type StoredEvent } from "@/models/Registration";
import Team from "@/models/Team";
import { agenticTeamCapacity, events, institution, type EventSlug } from "./events";
import { cutoffsFromSettings } from "./deadlines";
import { istDeadlineLabel } from "./event-dates";
import { ApiError, hasMongoCode } from "./http";
import { getEventSettings } from "./public-data";
import { legacyCombinedBranch, normalizeCollege, registrationOptions, rollNumberIdentity, semestersForCourse } from "./registration-options";
import type { Participant, UnifiedRegistration } from "./validation";

export const toStoredEvent = (event: EventSlug): StoredEvent => event === "dsa-challenge" ? "dsa" : event;
export const toPublicEvent = (event: StoredEvent): EventSlug => event === "dsa" ? "dsa-challenge" : event;

let indexSetup: Promise<unknown> | undefined;

export async function registrationDatabase() {
  const mongoose = await connectDB();
  indexSetup ??= (async () => {
    await Promise.all([Student.init(), Registration.init(), Team.init()]);
    await Promise.all([Student.createIndexes(), Registration.createIndexes(), Team.createIndexes()]);
    // Install course-scoped uniqueness before retiring the previous student indexes.
    const indexes = await Student.collection.indexes();
    const legacyNames = ["rollNumber_1", "collegeKey_1_rollNumber_1"];
    for (const { name, unique } of indexes) {
      if (!name || !unique || !legacyNames.includes(name)) continue;
      await Student.collection.dropIndex(name).catch((error: unknown) => {
        if (!hasMongoCode(error, 27)) throw error;
      });
    }
  })().catch((error: unknown) => {
    indexSetup = undefined;
    throw error;
  });
  await indexSetup;
  return mongoose;
}

export async function matchingStudents(
  participant: Pick<Participant, "college" | "email" | "rollNumber"> & { course?: Participant["course"] },
  session: ClientSession,
  excluding?: Types.ObjectId,
) {
  const collegeKey = normalizeCollege(participant.college);
  const rollNumberKey = rollNumberIdentity(participant.rollNumber);
  // Older rows have no normalized key. Compare their stored numbers without rewriting them.
  const separators = "[\\s./_-]*";
  const escaped = Array.from(rollNumberKey, (character) => character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const legacyNumber = new RegExp(`^${separators}${escaped.join(separators)}${separators}$`, "i");
  const candidates = await Student.find({
    ...(excluding && { _id: { $ne: excluding } }),
    $or: [
      { email: participant.email },
      { collegeKey, rollNumberKey },
      { rollNumber: legacyNumber, rollNumberKey: null },
    ],
  }).session(session);
  const rollMatches = candidates.filter((student) => (student.rollNumberKey ?? rollNumberIdentity(student.rollNumber)) === rollNumberKey &&
    (student.rollNumberKey ? student.collegeKey : normalizeCollege(student.college ?? student.collegeKey ?? institution)) === collegeKey &&
    (!participant.course || !student.course || student.course === participant.course));
  const legacy = rollMatches.filter((student) => !student.course);
  const legacyRegistrations = participant.course && legacy.length
    ? await Registration.find({ student: { $in: legacy.map(({ _id }) => _id) } }).select("student academics.course").session(session).lean()
    : [];

  return {
    collegeKey,
    rollNumberKey,
    emailMatch: candidates.find((student) => student.email === participant.email),
    rollMatches: rollMatches.filter((student) => {
      if (student.course || !participant.course) return true;
      const entries = legacyRegistrations.filter((entry) => entry.student.equals(student._id));
      // Without a course on every historical entry, the roll number may belong to either course.
      return !entries.length || entries.some((entry) => !entry.academics?.course || entry.academics.course === participant.course);
    }),
  };
}

export type RegistrationConfirmation = {
  fullName: string;
  rollNumber: string;
  registrations: { event: EventSlug; registrationId: string }[];
  team?: { teamName: string; teamCode: string };
  matchedExisting?: boolean;
};

function randomCode(bytes: number) {
  return randomBytes(bytes).toString("hex").toUpperCase();
}

type StudentDocument = { _id: Types.ObjectId; fullName: string; rollNumber: string; phone: string;
  course?: string; branch: string; batch?: string; semester?: number };
type RegistrationDocument = { _id: Types.ObjectId; event: StoredEvent; registrationId: string;
  status?: string; academics?: Partial<StoredAcademicDetails> | null; createdAt: Date };

// Academic details for a new registration row belonging to an existing student.
// Stored student fields win; the most recent registration fills gaps. Nothing is
// written back to the student record.
function profileAcademics(student: StudentDocument, rows: RegistrationDocument[]) {
  const latest = rows.reduce<RegistrationDocument | undefined>((newest, row) =>
    !newest || row.createdAt > newest.createdAt ? row : newest, undefined)?.academics;
  const course = student.course ?? latest?.course;
  const semester = student.semester !== undefined && student.semester !== null ? String(student.semester) : latest?.semester;
  const batch = student.batch ?? latest?.batch;
  const academics: Partial<StoredAcademicDetails> = {};
  if (course && (registrationOptions.course as readonly string[]).includes(course)) {
    academics.course = course as StoredAcademicDetails["course"];
  }
  if ([...registrationOptions.branch, legacyCombinedBranch].includes(student.branch)) {
    academics.branch = student.branch as StoredAcademicDetails["branch"];
  }
  if (batch && (registrationOptions.batch as readonly string[]).includes(batch)) {
    academics.batch = batch as StoredAcademicDetails["batch"];
  }
  if (semester && semestersForCourse(course).includes(semester)) {
    academics.semester = semester as StoredAcademicDetails["semester"];
  }
  return academics;
}

async function registerInTransaction({ competitions, agentic, participant }: UnifiedRegistration, session: ClientSession): Promise<RegistrationConfirmation> {
  const settings = await getEventSettings(session);
  const cutoffs = cutoffsFromSettings(settings);
  if (Date.now() >= cutoffs.registration) {
    throw new ApiError(409, `Registration closed on ${istDeadlineLabel(cutoffs.registration)}.`);
  }
  for (const event of competitions) {
    if (!settings.events[event].registrationOpen) throw new ApiError(409, `Registration for ${events[event].title} is currently closed.`);
  }

  const { course, branch, batch, semester } = participant;
  const { collegeKey, rollNumberKey, emailMatch, rollMatches } = await matchingStudents(participant, session);
  // A returning student may add competitions directly only when the submission
  // reproduces the stored email, roll number identity and phone number. Any
  // weaker match stays on the organizer-reviewed Manage Registration path.
  const returning = rollMatches.length === 1 && emailMatch && rollMatches[0]._id.equals(emailMatch._id) &&
    emailMatch.phone === participant.phone ? emailMatch : null;
  if (!returning && (emailMatch || rollMatches.length)) {
    throw new ApiError(409, "These details match an existing registration but could not be verified. Use Manage Registration to add competitions or request changes.");
  }

  let student: StudentDocument;
  let rows: RegistrationDocument[] = [];
  if (returning) {
    student = returning;
    rows = await Registration.find({ student: student._id }).session(session);
    const active = new Set(rows.filter((row) => row.status !== "cancelled").map((row) => toPublicEvent(row.event)));
    const awaiting = new Set(rows.filter((row) => row.status === "awaiting_team").map((row) => toPublicEvent(row.event)));
    const duplicates = competitions.filter((event) => active.has(event));
    if (duplicates.length) {
      const onlyAwaiting = duplicates.every((event) => awaiting.has(event));
      throw new ApiError(409, onlyAwaiting
        ? `Your ${duplicates.map((event) => events[event].title).join(", ")} registration is awaiting a team. Use Find a Team or Manage Registration to join or create one.`
        : `You already have an active registration for ${duplicates.map((event) => events[event].title).join(", ")}. Use Manage Registration to change it.`);
    }
    if (competitions.includes("agentic-ai") &&
        await Team.exists({ members: student._id, status: { $ne: "cancelled" } }).session(session)) {
      throw new ApiError(409, "You already belong to a team. Use Manage Registration to change your Skill Issue? team.");
    }
  } else {
    [student] = await Student.create([{ ...participant, semester: Number(semester), collegeKey, rollNumberKey }], { session });
  }

  let team: { _id: Types.ObjectId; teamName: string; teamCode: string } | null = null;
  if (agentic?.mode === "create-team") {
    [team] = await Team.create([{
      teamName: agentic.teamName,
      teamCode: randomCode(5),
      leader: student._id,
      members: [student._id],
    }], { session });
  }
  if (agentic?.mode === "join-team") {
    if (Date.now() >= cutoffs.joining) {
      throw new ApiError(409, `Team joining closed on ${istDeadlineLabel(cutoffs.joining)}.`);
    }
    team = await Team.findOneAndUpdate({
      teamCode: agentic.teamCode,
      status: { $ne: "cancelled" },
      [`members.${agenticTeamCapacity - 1}`]: { $exists: false },
    }, { $push: { members: student._id } }, { session }).select("teamName teamCode");
    if (!team) {
      const exists = await Team.exists({ teamCode: agentic.teamCode, status: { $ne: "cancelled" } }).session(session);
      throw exists ? new ApiError(409, "This team already has six members.") : new ApiError(404, "No active team matches that code.");
    }
  }

  const byEvent = new Map(rows.map((row) => [toPublicEvent(row.event), row]));
  const added = competitions.filter((event) => !byEvent.has(event));
  const fresh = added.map((event) => ({ event, registrationId: `GK27-${randomCode(7)}` }));
  const academics = returning ? profileAcademics(student, rows) : { course, branch, batch, semester };
  if (fresh.length) {
    await Registration.insertMany(fresh.map(({ event, registrationId }) => ({
      student: student._id,
      event: toStoredEvent(event),
      registrationId,
      rollNumber: student.rollNumber,
      team: event === "agentic-ai" ? team?._id : null,
      academics,
    })), { session });
  }
  const registrationIds = new Map(fresh.map(({ event, registrationId }) => [event, registrationId]));
  for (const event of competitions) {
    const existing = byEvent.get(event);
    if (!existing) continue;
    await Registration.updateOne({ _id: existing._id }, {
      $set: { status: "registered", ...(event === "agentic-ai" && team ? { team: team._id } : {}) },
    }, { session });
    registrationIds.set(event, existing.registrationId);
  }
  const registrations = competitions.map((event) => ({ event, registrationId: registrationIds.get(event)! }));
  return {
    fullName: student.fullName,
    rollNumber: student.rollNumber,
    registrations,
    ...(team && { team: { teamName: team.teamName, teamCode: team.teamCode } }),
    ...(returning && { matchedExisting: true }),
  };
}

export async function registerParticipant(input: UnifiedRegistration) {
  const mongoose = await registrationDatabase();
  try {
    return await mongoose.connection.transaction((session) => registerInTransaction(input, session));
  } catch (error) {
    if (!hasMongoCode(error, 11000)) throw error;
    // An overlapping submission can create the student first. Re-read their identity and registrations.
    try {
      return await mongoose.connection.transaction((session) => registerInTransaction(input, session));
    } catch (retryError) {
      if (hasMongoCode(retryError, 11000)) throw new ApiError(409, "This registration conflicts with an existing record. Please check your details.");
      throw retryError;
    }
  }
}

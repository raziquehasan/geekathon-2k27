import { randomBytes } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import connectDB from "@/lib/mongodb";
import Student from "@/models/Student";
import Registration, { type StoredEvent } from "@/models/Registration";
import Team from "@/models/Team";
import { agenticTeamCapacity, events, institution, type EventSlug } from "./events";
import { ApiError, hasMongoCode } from "./http";
import { getEventSettings } from "./public-data";
import { normalizeCollege, rollNumberIdentity } from "./registration-options";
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
};

function randomCode(bytes: number) {
  return randomBytes(bytes).toString("hex").toUpperCase();
}

async function registerInTransaction({ competitions, agentic, participant }: UnifiedRegistration, session: ClientSession): Promise<RegistrationConfirmation> {
  const settings = await getEventSettings(session);
  for (const event of competitions) {
    if (!settings.events[event].registrationOpen) throw new ApiError(409, `Registration for ${events[event].title} is currently closed.`);
  }

  const { course, branch, batch, semester } = participant;
  const { collegeKey, rollNumberKey, emailMatch, rollMatches } = await matchingStudents(participant, session);
  let student = rollMatches[0];
  if (student) {
    const ids = rollMatches.map(({ _id }) => _id);
    const duplicates = await Registration.find({ student: { $in: ids }, event: { $in: competitions.map(toStoredEvent) } })
      .select("event").session(session).lean();
    const duplicateEvents = competitions.filter((event) => duplicates.some((entry) => entry.event === toStoredEvent(event)));
    if (duplicateEvents.length) {
      const titles = duplicateEvents.map((event) => events[event].title).join(", ");
      throw new ApiError(409, `This roll number is already registered for ${titles}. Deselect the registered competitions and submit again.`);
    }
    if (competitions.includes("agentic-ai") && await Team.exists({
      $or: [{ members: { $in: ids } }, { leader: { $in: ids } }],
    }).session(session)) {
      throw new ApiError(409, `This roll number already belongs to a team for ${events["agentic-ai"].title} Deselect this competition and submit again.`);
    }
  }
  if (rollMatches.length > 1 || (emailMatch && !student?._id.equals(emailMatch._id))) {
    throw new ApiError(409, "The email and college roll number conflict with an existing record. Check your details or contact the organizers.");
  }
  if (student) {
    // Serialize concurrent registrations and deletion without replacing an existing student's contact details.
    const locked = await Student.updateOne({ _id: student._id }, { $inc: { __v: 1 } }, { session });
    if (!locked.matchedCount) throw new ApiError(409, "This student record changed. Please submit your registration again.");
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
    team = await Team.findOneAndUpdate({
      teamCode: agentic.teamCode,
      status: "active",
      [`members.${agenticTeamCapacity - 1}`]: { $exists: false },
    }, { $push: { members: student._id } }, { session }).select("teamName teamCode");
    if (!team) {
      const exists = await Team.exists({ teamCode: agentic.teamCode, status: "active" }).session(session);
      throw exists ? new ApiError(409, "This team already has six members.") : new ApiError(404, "No active team matches that code.");
    }
  }
  const registrations = competitions.map((event) => ({ event, registrationId: `GK27-${randomCode(7)}` }));
  const academics = { course, branch, batch, semester };
  await Registration.insertMany(registrations.map(({ event, registrationId }) => ({
    student: student._id,
    event: toStoredEvent(event),
    registrationId,
    rollNumber: participant.rollNumber,
    team: event === "agentic-ai" ? team?._id : null,
    academics,
  })), { session });
  return {
    fullName: participant.fullName,
    rollNumber: participant.rollNumber,
    registrations,
    ...(team && { team: { teamName: team.teamName, teamCode: team.teamCode } }),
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

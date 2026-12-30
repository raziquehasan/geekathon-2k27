import { randomBytes } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import connectDB from "@/lib/mongodb";
import Student from "@/models/Student";
import Registration, { type StoredEvent } from "@/models/Registration";
import Team from "@/models/Team";
import { agenticTeamCapacity, institution, type EventSlug } from "./events";
import { ApiError, hasMongoCode } from "./http";
import { getEventSettings } from "./public-data";
import type { ParticipantInput } from "./validation";

export const toStoredEvent = (event: EventSlug): StoredEvent => event === "dsa-challenge" ? "dsa" : event;
export const toPublicEvent = (event: StoredEvent): EventSlug => event === "dsa" ? "dsa-challenge" : event;

let indexSetup: Promise<unknown> | undefined;

export async function registrationDatabase() {
  const mongoose = await connectDB();
  indexSetup ??= (async () => {
    await Promise.all([Student.init(), Registration.init(), Team.init()]);
    // Existing projects may already have the old globally unique roll-number index.
    // Install the college-scoped index before removing that exact legacy index.
    await Promise.all([Student.createIndexes(), Registration.createIndexes(), Team.createIndexes()]);
    const indexes = await Student.collection.indexes();
    const legacy = indexes.find((index) => index.name === "rollNumber_1" &&
      index.unique && index.key.rollNumber === 1 && Object.keys(index.key).length === 1);
    if (legacy?.name) {
      await Student.collection.dropIndex(legacy.name).catch((error: unknown) => {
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

function normalizeCollege(college: string) {
  const key = college.normalize("NFKC").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const macet = institution.toLowerCase().replace(" & ", " and ");
  return ["macet", "macet patna", macet, `${macet} patna`].includes(key) ? "macet" : key || college.toLowerCase();
}

export async function matchingStudents(
  participant: Pick<ParticipantInput, "college" | "email" | "rollNumber">,
  session: ClientSession,
  excluding?: Types.ObjectId,
) {
  const collegeKey = normalizeCollege(participant.college);
  const candidates = await Student.find({
    ...(excluding && { _id: { $ne: excluding } }),
    $or: [
      { email: participant.email },
      { rollNumber: participant.rollNumber, collegeKey: { $in: [collegeKey, null] } },
    ],
  }).session(session);
  return {
    collegeKey,
    emailMatch: candidates.find((student) => student.email === participant.email),
    rollMatches: candidates.filter((student) => student.rollNumber === participant.rollNumber &&
      (student.collegeKey ?? normalizeCollege(student.college ?? institution)) === collegeKey),
  };
}

type RegistrationRequest =
  | { mode: "individual"; event: Exclude<EventSlug, "agentic-ai">; participant: ParticipantInput }
  | { mode: "create-team"; participant: ParticipantInput; teamName: string }
  | { mode: "join-team"; participant: ParticipantInput; teamCode: string };

function randomCode(bytes: number) {
  return randomBytes(bytes).toString("hex").toUpperCase();
}

async function registerInTransaction(input: RegistrationRequest, session: ClientSession) {
  const event = input.mode === "individual" ? input.event : "agentic-ai";
  const storedEvent = toStoredEvent(event);
  const settings = await getEventSettings(session);
  if (!settings.events[event].registrationOpen) throw new ApiError(409, "Registration for this competition is currently closed.");

  const { course, batch, semester, ...participant } = input.participant;
  const { collegeKey, emailMatch, rollMatches } = await matchingStudents(participant, session);
  let student = rollMatches[0];
  if (student) {
    const ids = rollMatches.map(({ _id }) => _id);
    if (await Registration.exists({ student: { $in: ids }, event: storedEvent }).session(session)) {
      throw new ApiError(409, "This roll number or registration number is already registered for this competition.");
    }
    if (event === "agentic-ai" && await Team.exists({
      $or: [{ members: { $in: ids } }, { leader: { $in: ids } }],
    }).session(session)) {
      throw new ApiError(409, "This roll number or registration number already belongs to an Agentic AI team.");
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
    [student] = await Student.create([{ ...participant, semester: Number(semester), collegeKey }], { session });
  }

  let team: Types.ObjectId | null = null;
  let teamCode: string | undefined;
  if (input.mode === "create-team") {
    teamCode = randomCode(5);
    const [created] = await Team.create([{
      teamName: input.teamName,
      teamCode,
      leader: student._id,
      members: [student._id],
    }], { session });
    team = created._id;
  }
  if (input.mode === "join-team") {
    const joined = await Team.findOneAndUpdate({
      teamCode: input.teamCode,
      status: "active",
      [`members.${agenticTeamCapacity - 1}`]: { $exists: false },
    }, { $push: { members: student._id } }, { session }).select("_id");
    if (!joined) {
      const exists = await Team.exists({ teamCode: input.teamCode, status: "active" }).session(session);
      throw exists ? new ApiError(409, "This team already has six members.") : new ApiError(404, "No active team matches that code.");
    }
    team = joined._id;
  }
  const registrationId = `GK27-${randomCode(7)}`;
  // Store submitted selections with this entry, including for students who registered before the dropdowns.
  const academics = { course, branch: participant.branch, batch, semester };
  await Registration.create([{ student: student._id, event: storedEvent, registrationId, team, academics }], { session });
  return teamCode ? { registrationId, teamCode } : { registrationId };
}

export async function registerParticipant(input: RegistrationRequest) {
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

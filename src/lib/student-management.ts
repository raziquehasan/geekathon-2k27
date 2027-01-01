import { randomBytes } from "node:crypto";
import { Types, type ClientSession, type InferSchemaType } from "mongoose";
import Registration, { type StoredAcademicDetails } from "@/models/Registration";
import RegistrationAudit from "@/models/RegistrationAudit";
import Student from "@/models/Student";
import Team from "@/models/Team";
import TeamApplication from "@/models/TeamApplication";
import OrganizerNotification, { type NotificationKind } from "@/models/OrganizerNotification";
import { adminEmail } from "./auth";
import { cutoffsFromSettings, getDeadlineCutoffs } from "./deadlines";
import { istDeadlineLabel } from "./event-dates";
import { agenticTeamCapacity, eventSlugs, institution, type EventSlug } from "./events";
import { ApiError, hasMongoCode } from "./http";
import { managementClock, type DeadlineCutoffs, type ManagementAction, type ManagementProfile, type ManagementView, type ProfileEdit, type StudentSearchResult, type TeamChoice } from "./management-types";
import connectDB from "./mongodb";
import { getEventSettings } from "./public-data";
import { matchingStudents, toPublicEvent, toStoredEvent } from "./registration-data";
import { generateRollNumber, legacyCombinedBranch, normalizeCollege, registrationOptions, rollNumberPrefix, semestersForCourse } from "./registration-options";

type StudentRecord = InferSchemaType<typeof Student.schema> & { _id: Types.ObjectId };
type RegistrationRecord = InferSchemaType<typeof Registration.schema> & { _id: Types.ObjectId };
type AuditContext = { request?: Types.ObjectId; emergency?: { reason: string } };
const active = { $ne: "cancelled" } as const;
const showcase = "agentic-ai" satisfies EventSlug;
const academicFields = ["course", "branch", "batch", "semester"] as const;
const contactFields = ["fullName", "email", "phone", "college"] as const;

export async function requireStudentEditing(session?: ClientSession) {
  const cutoffs = session ? cutoffsFromSettings(await getEventSettings(session)) : await getDeadlineCutoffs();
  if (Date.now() >= cutoffs.editing) {
    throw new ApiError(409, `Registration change requests closed on ${istDeadlineLabel(cutoffs.editing)}.`);
  }
}

async function requireDeadlineOpen(cutoffs: DeadlineCutoffs, key: "departure" | "joining", context: AuditContext) {
  if (context.emergency || Date.now() < cutoffs[key]) return;
  const label = key === "departure" ? "team departure" : "team joining";
  throw new ApiError(409, `The ${label} deadline has passed. An organizer can record an emergency override with a reason.`);
}

async function teamCutoffs(session: ClientSession) {
  return cutoffsFromSettings(await getEventSettings(session));
}

export async function notifyOrganizers(
  kind: NotificationKind, student: Types.ObjectId,
  details: { team?: Types.ObjectId; application?: Types.ObjectId; note?: string } = {},
  session?: ClientSession,
) {
  const entry = { kind, student, ...details };
  if (session) await OrganizerNotification.create([entry], { session });
  else await OrganizerNotification.create(entry);
}

function personSummary(student: StudentRecord): StudentSearchResult {
  return { id: String(student._id), fullName: student.fullName, email: student.email, phone: student.phone, rollNumber: student.rollNumber };
}

function profileData(student: StudentRecord, registrations: RegistrationRecord[]): ManagementProfile {
  const latest = registrations[0]?.academics;
  return {
    ...personSummary(student),
    college: student.college ?? institution,
    course: student.course ?? latest?.course ?? "",
    branch: student.branch,
    batch: student.batch ?? latest?.batch ?? "",
    semester: String(student.semester ?? latest?.semester ?? ""),
  };
}

function registrationsFor(student: Types.ObjectId) {
  return Registration.find({ student }).sort({ createdAt: -1, _id: -1 });
}

function currentTeam(student: Types.ObjectId) {
  return Team.findOne({ members: student, status: active });
}

export async function searchStudents(query: string): Promise<StudentSearchResult[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  if (term.length > 120) throw new ApiError(400, "Enter a shorter search term.");
  await connectDB();
  const escaped = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const linked = await Registration.findOne({ registrationId: term }).select("student").lean();
  const matches = await Student.find({
    $or: [{ fullName: escaped }, { email: escaped }, { phone: escaped }, { rollNumber: escaped },
      ...(linked ? [{ _id: linked.student }] : [])],
  }).sort({ fullName: 1, _id: 1 }).limit(30).lean();
  return matches.map(personSummary);
}

export async function getStudentManagement(id: string): Promise<ManagementView> {
  await connectDB();
  const student = await Student.findById(id).lean();
  if (!student) throw new ApiError(404, "Student record not found.");
  const [registrations, team, history, settings] = await Promise.all([
    registrationsFor(student._id).lean(),
    currentTeam(student._id).lean(),
    RegistrationAudit.find({ student: student._id }).sort({ createdAt: -1, _id: -1 }).limit(75).lean(),
    getEventSettings(),
  ]);
  const members = team ? await Student.find({ _id: { $in: team.members } }).select("fullName").lean() : [];
  const names = new Map(members.map((member) => [String(member._id), member.fullName]));
  return {
    ...managementClock(Date.now(), cutoffsFromSettings(settings)),
    profile: profileData(student, registrations),
    participation: registrations.map((entry) => ({
      event: toPublicEvent(entry.event),
      status: entry.status === "cancelled" ? "cancelled" : entry.status === "awaiting_team" ? "awaiting_team" : "registered",
      registrationId: entry.registrationId, createdAt: entry.createdAt.toISOString(),
    })),
    openEvents: eventSlugs.filter((slug) => settings.events[slug].registrationOpen),
    team: team ? {
      name: team.teamName, code: team.teamCode, recruitmentStatus: team.recruitmentStatus ?? "closed",
      members: team.members.map((member) => ({
        id: String(member), name: names.get(String(member)) ?? "Participant unavailable",
        isLeader: team.leader.equals(member), isSelf: student._id.equals(member),
      })),
    } : null,
    history: history.map((entry) => ({
      id: String(entry._id), action: entry.action, fields: entry.fields, events: entry.events,
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}

async function recordChange(student: Types.ObjectId, action: string, context: AuditContext, session: ClientSession,
  details: { fields?: string[]; events?: EventSlug[]; team?: Types.ObjectId; application?: Types.ObjectId; reason?: string } = {}) {
  await RegistrationAudit.create([{
    student, actor: adminEmail() ?? "admin", action, request: context.request,
    reason: context.emergency?.reason ?? details.reason, ...details,
  }], { session });
}

async function lockStudent(id: string | Types.ObjectId, session: ClientSession) {
  const student = await Student.findByIdAndUpdate(id, { $inc: { __v: 1 } }, { new: true, session });
  if (!student) throw new ApiError(404, "Student record not found.");
  return student;
}

function academicValue(value: string, previous: string, options: readonly string[], label: string) {
  if (value !== previous && !options.includes(value)) throw new ApiError(400, `Select a valid ${label}.`);
  return value;
}

async function updateProfile(student: StudentRecord, draft: ProfileEdit, rows: RegistrationRecord[], context: AuditContext, session: ClientSession) {
  const previous = profileData(student, rows);
  const course = academicValue(draft.course, previous.course, registrationOptions.course, "course");
  const branch = academicValue(draft.branch, previous.branch, registrationOptions.branch, "branch");
  const batch = academicValue(draft.batch, previous.batch, registrationOptions.batch, "batch");
  const semester = academicValue(draft.semester, previous.semester, semestersForCourse(course), "semester");
  if (course !== previous.course && semester && !semestersForCourse(course).includes(semester)) {
    throw new ApiError(400, "Select a semester available for the new course.");
  }
  const prefix = rollNumberPrefix(branch, draft.college);
  const previousPrefix = rollNumberPrefix(previous.branch, previous.college);
  const input = draft.rollNumberInput;
  let rollNumber = previous.rollNumber;
  if (input.mode === "generated") {
    if (prefix === null || !registrationOptions.batch.includes(batch as StoredAcademicDetails["batch"])) {
      throw new ApiError(400, "Select the college, branch and batch for this smart roll number.");
    }
    rollNumber = generateRollNumber(prefix, input.studentNumber, batch);
  } else if (input.mode === "manual") {
    if (prefix !== null) throw new ApiError(400, "Enter the two middle digits using the smart roll number fields.");
    rollNumber = input.rollNumber;
  } else if (prefix !== previousPrefix || (prefix !== null && batch !== previous.batch)) {
    throw new ApiError(400, "Update the roll number to match the new college, branch or batch.");
  }
  const next = { ...draft, course, branch, batch, semester, rollNumber };
  const changed = [...contactFields, ...academicFields, "rollNumber" as const].filter((field) => previous[field] !== next[field]);
  if (!changed.length) return;

  const registeredCourse = registrationOptions.course.find((value) => value === course);
  const { collegeKey, rollNumberKey, emailMatch, rollMatches } = await matchingStudents({
    college: draft.college, email: draft.email, rollNumber, course: registeredCourse,
  }, session, student._id);
  const identityChanged = changed.includes("course") || changed.includes("college") || changed.includes("rollNumber");
  if ((changed.includes("email") && emailMatch) || (identityChanged && rollMatches.length)) {
    throw new ApiError(409, "The email or college roll number belongs to another participant.");
  }
  const studentFields: Record<string, unknown> = Object.fromEntries(changed.map((field) => [field, next[field]]));
  if (changed.includes("semester")) studentFields.semester = Number(semester);
  if (changed.includes("college")) studentFields.collegeKey = normalizeCollege(draft.college);
  if (registeredCourse && identityChanged) {
    Object.assign(studentFields, { collegeKey, course: registeredCourse, rollNumberKey });
  }
  await Student.updateOne({ _id: student._id }, { $set: studentFields }, { session, runValidators: true });

  const registrationFields: Record<string, string> = {};
  for (const field of academicFields) if (changed.includes(field)) registrationFields[`academics.${field}`] = next[field];
  if (changed.includes("rollNumber")) registrationFields.rollNumber = rollNumber;
  if (Object.keys(registrationFields).length) {
    await Registration.updateMany({ student: student._id }, { $set: registrationFields }, { session, runValidators: true });
  }
  await recordChange(student._id, "Student details updated", context, session, { fields: changed });
}

type TeamDocument = NonNullable<Awaited<ReturnType<typeof currentTeam>>>;

export async function detachTeam(student: Types.ObjectId, team: TeamDocument, context: AuditContext, session: ClientSession) {
  await requireDeadlineOpen(await teamCutoffs(session), "departure", context);
  const remaining = team.members.filter((member) => !member.equals(student));
  if (team.leader.equals(student) && remaining.length) {
    throw new ApiError(409, "Transfer leadership to a current member before the leader leaves.");
  }
  if (remaining.length) {
    team.members = remaining;
  } else {
    team.status = "cancelled";
    team.formerMembers = team.members;
    // The existing unique multikey index allows only one empty roster. An archived
    // team's own ID occupies its index entry, while formerMembers retains its roster.
    // Archived records are excluded from every active membership query.
    team.members = [team._id];
  }
  await team.save({ session });
  await recordChange(student, "Left project team", context, session, { events: [showcase], team: team._id });
}

async function addToTeam(student: Types.ObjectId, team: TeamDocument, context: AuditContext, session: ClientSession) {
  if (team.members.some((member) => member.equals(student))) return;
  if (team.members.length >= agenticTeamCapacity) throw new ApiError(409, "This team already has six members.");
  team.members.push(student);
  await team.save({ session });
  await recordChange(student, "Joined project team", context, session, { events: [showcase], team: team._id });
}

async function chooseTeam(student: Types.ObjectId, previous: TeamDocument | null, choice: TeamChoice, context: AuditContext, session: ClientSession) {
  const cutoffs = await teamCutoffs(session);
  // Leaving an existing team is governed by the earlier departure deadline;
  // joining or creating a first team is governed by the joining deadline.
  await requireDeadlineOpen(cutoffs, previous ? "departure" : "joining", context);
  if (choice.mode === "join-team") {
    const next = await Team.findOne({ teamCode: choice.teamCode, status: active }).session(session);
    if (!next) throw new ApiError(404, "No active team matches that team code.");
    if (previous?._id.equals(next._id)) return next;
    if (previous) await detachTeam(student, previous, context, session);
    await addToTeam(student, next, context, session);
    await notifyOrganizers("team_joined", student, { team: next._id }, session);
    return next;
  }
  if (previous) await detachTeam(student, previous, context, session);
  const [team] = await Team.create([{
    teamName: choice.teamName, teamCode: randomBytes(5).toString("hex").toUpperCase(), leader: student, members: [student],
  }], { session });
  await recordChange(student, "Created project team", context, session, { events: [showcase], team: team._id });
  await notifyOrganizers("team_joined", student, { team: team._id }, session);
  return team;
}

async function setParticipation(student: StudentRecord, rows: RegistrationRecord[], action: Extract<ManagementAction, { kind: "participation" }>,
  context: AuditContext, session: ClientSession) {
  const existing = new Map(rows.map((row) => [toPublicEvent(row.event), row]));
  const selected = new Set(action.events);
  // Awaiting-team registrations stay on record and are reactivated in place when
  // the student chooses a team again; cancelled rows behave the same way.
  const dormant = (row: RegistrationRecord | undefined) => !row || row.status === "cancelled" || row.status === "awaiting_team";
  const additions = action.events.filter((slug) => dormant(existing.get(slug)));
  // Only actively registered rows count as withdrawals; awaiting_team rows that
  // are not re-selected are simply cancelled below.
  const removals = rows.filter((row) => row.status === "registered" && !selected.has(toPublicEvent(row.event)));
  const staleAwaiting = rows.filter((row) => row.status === "awaiting_team" && !selected.has(toPublicEvent(row.event)));
  const withdrawn = removals.map((row) => toPublicEvent(row.event));
  if (removals.length && !action.confirmWithdrawal) throw new ApiError(400, "Confirm the listed withdrawals before saving.");
  if (action.confirmWithdrawal && (withdrawn.length !== action.expectedWithdrawals?.length ||
      !withdrawn.every((slug) => action.expectedWithdrawals?.includes(slug)))) {
    throw new ApiError(409, "Participation changed. Reload the record and confirm the current withdrawals.");
  }
  if (action.team && !selected.has(showcase)) throw new ApiError(400, "Select the Project Showcase before choosing a team.");
  if (context.request && additions.length) {
    const settings = await getEventSettings(session);
    // Only genuinely new or cancelled entries need an open registration gate;
    // reactivating an awaiting-team row is not a new entry.
    const gated = additions.filter((slug) => {
      const row = existing.get(slug);
      return !row || row.status === "cancelled";
    });
    if (gated.some((slug) => !settings.events[slug].registrationOpen)) {
      throw new ApiError(409, "A requested competition is currently closed.");
    }
  }

  let team = await currentTeam(student._id).session(session);
  if (selected.has(showcase) && action.team) team = await chooseTeam(student._id, team, action.team, context, session);
  if (additions.includes(showcase) && !team) throw new ApiError(400, "Choose Create a Team or Join a Team for the Project Showcase.");
  const leavingTeam = Boolean(team && removals.some((entry) => entry.event === showcase));
  if (leavingTeam) await detachTeam(student._id, team!, context, session);
  if (removals.length) {
    // Leaving a team keeps the Skill Issue? registration alive as awaiting_team
    // (same document, team association removed) instead of cancelling it.
    const awaitingRows = leavingTeam ? removals.filter((row) => row.event === showcase) : [];
    const cancelledRows = [...removals.filter((row) => !awaitingRows.includes(row)), ...staleAwaiting];
    if (awaitingRows.length) {
      await Registration.updateMany({ _id: { $in: awaitingRows.map((row) => row._id) } },
        { $set: { status: "awaiting_team", team: null } }, { session });
      await recordChange(student._id, "Left project team — awaiting a new team", context, session,
        { events: [showcase], team: team?._id });
      await notifyOrganizers("member_removed", student._id, { team: team?._id, note: "Student left the team voluntarily." }, session);
    }
    if (cancelledRows.length) {
      await Registration.updateMany({ _id: { $in: cancelledRows.map((row) => row._id) } }, { $set: { status: "cancelled" } }, { session });
      await recordChange(student._id, "Withdrew from competition", context, session,
        { events: cancelledRows.map((row) => toPublicEvent(row.event)) });
    }
  }
  const profile = profileData(student, rows);
  const options: Record<(typeof academicFields)[number], readonly string[]> = {
    course: registrationOptions.course, branch: [...registrationOptions.branch, legacyCombinedBranch],
    batch: registrationOptions.batch, semester: semestersForCourse(profile.course),
  };
  const academics = Object.fromEntries(academicFields.filter((field) => options[field].includes(profile[field])).map((field) => [field, profile[field]]));
  for (const slug of additions) {
    const row = existing.get(slug);
    const teamId = slug === showcase ? team?._id : null;
    if (row) {
      await Registration.updateOne({ _id: row._id }, { $set: { status: "registered", team: teamId } }, { session });
    } else {
      await Registration.create([{
        student: student._id, event: toStoredEvent(slug), registrationId: `GK27-${randomBytes(7).toString("hex").toUpperCase()}`,
        rollNumber: student.rollNumber, team: teamId, academics,
      }], { session });
    }
    await recordChange(student._id, row ? "Rejoined competition" : "Added competition", context, session, { events: [slug], team: teamId ?? undefined });
  }
  if (action.team && !additions.includes(showcase)) {
    await Registration.updateOne({ student: student._id, event: showcase, status: active }, { $set: { team: team?._id } }, { session });
  }
}

async function teamAction(student: StudentRecord, action: Exclude<ManagementAction, { kind: "profile" | "participation" }>,
  context: AuditContext, session: ClientSession) {
  const team = await currentTeam(student._id).session(session);
  if (!team) throw new ApiError(409, "The selected student is not on an active team.");
  if (context.request && !team.leader.equals(student._id)) {
    throw new ApiError(403, "Only the current team leader can request this change.");
  }
  if (action.kind === "rename-team") {
    if (team.teamName === action.teamName) return;
    team.teamName = action.teamName;
    await team.save({ session });
    await recordChange(student._id, "Renamed project team", context, session, { fields: ["teamName"], team: team._id });
    return;
  }
  if (action.kind === "set-recruitment") {
    if (!team.leader.equals(student._id)) {
      throw new ApiError(403, "Only the current team leader can change recruitment.");
    }
    if (action.status === "open") {
      await requireDeadlineOpen(await teamCutoffs(session), "joining", context);
    }
    if ((team.recruitmentStatus ?? "closed") === action.status) return;
    team.recruitmentStatus = action.status;
    team.recruitmentUpdatedAt = new Date();
    team.recruitmentUpdatedBy = adminEmail() ?? "admin";
    await team.save({ session });
    await recordChange(student._id, `Set team recruitment to ${action.status}`, context, session, { team: team._id });
    return;
  }
  const member = await lockStudent(action.memberId, session);
  const onTeam = team.members.some((id) => id.equals(member._id));
  if (action.kind === "add-member") {
    if (onTeam) return;
    const oldTeam = await currentTeam(member._id).session(session);
    if (oldTeam) throw new ApiError(409, "The consenting student already belongs to a team. Handle their team switch separately.");
    const memberRows = await registrationsFor(member._id).session(session).lean();
    const memberEvents = new Set(memberRows.filter((row) => row.status !== "cancelled").map((row) => toPublicEvent(row.event)));
    memberEvents.add(showcase);
    await setParticipation(member, memberRows, {
      kind: "participation", events: [...memberEvents], team: { mode: "join-team", teamCode: team.teamCode },
    }, context, session);
    await recordChange(student._id, "Added a consenting team member", context, session, { team: team._id });
    return;
  }
  if (!onTeam) throw new ApiError(409, "That student is no longer a member of this team.");
  if (action.kind === "transfer-leadership") {
    if (team.leader.equals(member._id)) return;
    const previous = team.leader;
    team.leader = member._id;
    await team.save({ session });
    await recordChange(previous, "Transferred team leadership", context, session, { team: team._id });
    await recordChange(member._id, "Became team leader", context, session, { team: team._id });
    return;
  }
  if (team.leader.equals(member._id)) throw new ApiError(409, "Transfer leadership before removing the team leader.");
  await detachTeam(member._id, team, context, session);
  // Removal preserves the Skill Issue? registration as awaiting_team so the
  // student can join or create another team before the joining deadline.
  await Registration.updateOne(
    { student: member._id, event: showcase, status: { $in: ["registered", "awaiting_team"] } },
    { $set: { status: "awaiting_team", team: null } },
    { session },
  );
  await recordChange(member._id, "Removed from project team — awaiting a new team", context, session, { events: [showcase], team: team._id });
  await notifyOrganizers("member_removed", member._id, {
    team: team._id, note: "Inform the student immediately that they were removed from the team.",
  }, session);
}

export async function applyManagementAction(id: string | Types.ObjectId, action: ManagementAction, context: AuditContext, session: ClientSession) {
  const student = await lockStudent(id, session);
  if (action.kind === "profile" || action.kind === "participation") {
    const rows = await registrationsFor(student._id).session(session).lean();
    if (action.kind === "profile") await updateProfile(student, action.profile, rows, context, session);
    else await setParticipation(student, rows, action, context, session);
  } else {
    await teamAction(student, action, context, session);
  }
}

export async function managementTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const mongoose = await connectDB();
  await Promise.all([RegistrationAudit.init(), OrganizerNotification.init(), TeamApplication.init()]);
  try {
    return await mongoose.connection.transaction(work);
  } catch (error) {
    if (hasMongoCode(error, 11000)) throw new ApiError(409, "This change conflicts with an existing student, registration or team record.");
    throw error;
  }
}

export async function manageStudent(id: string, action: ManagementAction) {
  const emergency = "emergency" in action ? action.emergency : undefined;
  await managementTransaction((session) => applyManagementAction(id, action, { emergency }, session));
  return getStudentManagement(id);
}

export async function withdrawRegistration(id: string) {
  await managementTransaction(async (session) => {
    const entry = await Registration.findById(id).session(session);
    if (!entry) throw new ApiError(404, "Registration not found.");
    if (entry.status === "cancelled") return;
    const student = await lockStudent(entry.student, session);
    const rows = await registrationsFor(student._id).session(session).lean();
    const events = rows.filter((row) => !row._id.equals(entry._id) && row.status !== "cancelled").map((row) => toPublicEvent(row.event));
    await setParticipation(student, rows, {
      kind: "participation", events, confirmWithdrawal: true, expectedWithdrawals: [toPublicEvent(entry.event)],
    }, {}, session);
    // A direct admin withdrawal cancels the entry even when leaving a team
    // would otherwise preserve it as awaiting_team for rejoining.
    await Registration.updateOne({ _id: entry._id }, { $set: { status: "cancelled" } }, { session });
  });
}

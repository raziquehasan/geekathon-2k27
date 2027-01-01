import type { ClientSession, Types } from "mongoose";
import connectDB from "@/lib/mongodb";
import Registration from "@/models/Registration";
import RegistrationAudit from "@/models/RegistrationAudit";
import Student from "@/models/Student";
import Team from "@/models/Team";
import TeamApplication, { type ApplicationStatus } from "@/models/TeamApplication";
import OrganizerNotification from "@/models/OrganizerNotification";
import { adminEmail } from "./auth";
import { cutoffsFromSettings, getDeadlineCutoffs } from "./deadlines";
import { agenticTeamCapacity } from "./events";
import { ApiError, hasMongoCode } from "./http";
import type { applicationDecisionSchema, recruitmentStatusSchema, teamApplicationSchema } from "./management-validation";
import type { z } from "zod";
import { getEventSettings } from "./public-data";
import { detachTeam, managementTransaction } from "./student-management";

const showcase = "agentic-ai";
const liveStatuses: ApplicationStatus[] = ["pending_verification", "pending_decision"];

type ApplicationInput = z.output<typeof teamApplicationSchema>;
type ApplicationDecision = z.output<typeof applicationDecisionSchema>;
type RecruitmentStatusInput = z.output<typeof recruitmentStatusSchema>;

export interface RecruitingTeam {
  id: string;
  teamName: string;
  leaderName: string;
  leaderRollMasked: string;
  memberCount: number;
  slotsAvailable: number;
  recruitmentStatus: "open" | "paused" | "closed";
}

function maskRollNumber(rollNumber: string) {
  const roll = rollNumber.trim();
  if (roll.length <= 4) return `${roll.slice(0, 1)}••`;
  return `${roll.slice(0, 2)}${"•".repeat(Math.min(3, roll.length - 4))}${roll.slice(-2)}`;
}

function studentSummary(student: { fullName: string; rollNumber: string; email: string; phone: string } | null) {
  if (!student) return null;
  return { fullName: student.fullName, rollNumber: student.rollNumber, email: student.email, phone: student.phone };
}

// ---------- Public ----------

export async function listRecruitingTeams(): Promise<RecruitingTeam[]> {
  await connectDB();
  const teams = await Team.find({
    status: "active",
    recruitmentStatus: "open",
    [`members.${agenticTeamCapacity - 1}`]: { $exists: false },
  }).sort({ teamName: 1, _id: 1 })
    .populate<{ leader: { fullName: string; rollNumber: string } | null }>(
      { path: "leader", model: Student, select: "fullName rollNumber" },
    ).lean();
  return teams.map((team) => ({
    id: String(team._id),
    teamName: team.teamName,
    leaderName: team.leader?.fullName ?? "Team leader",
    leaderRollMasked: maskRollNumber(team.leader?.rollNumber ?? ""),
    memberCount: team.members.length,
    slotsAvailable: agenticTeamCapacity - team.members.length,
    recruitmentStatus: team.recruitmentStatus,
  }));
}

function references(registrationId: string) {
  return [...new Set([registrationId, registrationId.toUpperCase(), registrationId.toLowerCase()])];
}

// Always acknowledged publicly; eligibility is decided by organizers during
// verification so the response never reveals whether a registration exists.
export async function submitTeamApplication(input: ApplicationInput) {
  await connectDB();
  const [team, registration, cutoffs] = await Promise.all([
    Team.findById(input.teamId).select("status recruitmentStatus members").lean(),
    Registration.findOne({ registrationId: { $in: references(input.registrationId) } })
      .select("student event status").lean(),
    getDeadlineCutoffs(),
  ]);

  const student = registration?.student ?? null;
  let status: ApplicationStatus = "pending_verification";
  let closedReason: string | undefined;

  const eligibleRegistration = registration && registration.event === showcase &&
    (registration.status === "registered" || registration.status === "awaiting_team");
  if (registration && !eligibleRegistration) {
    status = "closed";
    closedReason = "The registration is not eligible for team applications.";
  } else if (team && student) {
    if (team.status !== "active" || !team.recruitmentStatus || team.recruitmentStatus !== "open") {
      status = "closed";
      closedReason = "This team is not recruiting.";
    } else if (team.members.length >= agenticTeamCapacity) {
      status = "closed";
      closedReason = "This team is full.";
    } else if (Date.now() >= cutoffs.joining) {
      status = "expired";
      closedReason = "The team joining deadline has passed.";
    } else if (team.members.some((member) => member.equals(student))) {
      status = "closed";
      closedReason = "The student already belongs to this team.";
    } else {
      const otherTeam = await Team.exists({ members: student, status: "active", _id: { $ne: team._id } });
      if (otherTeam && Date.now() >= cutoffs.departure) {
        status = "closed";
        closedReason = "The team departure deadline has passed.";
      }
    }
  } else if (!team) {
    status = "closed";
    closedReason = "This team is not available.";
  }

  if (student && status === "pending_verification") {
    const duplicate = await TeamApplication.exists({
      student, team: team!._id, status: { $in: liveStatuses },
    });
    if (duplicate) return;
  }

  try {
    await TeamApplication.create({
      registrationId: input.registrationId,
      student: student ?? undefined,
      team: input.teamId,
      message: input.message,
      status,
      closedReason,
    });
  } catch (error) {
    // A concurrent identical submission loses the partial unique index race.
    if (!hasMongoCode(error, 11000)) throw error;
  }
}

// ---------- Admin ----------

export async function listTeamApplications(filters: URLSearchParams) {
  await connectDB();
  const status = filters.get("status");
  if (status && !["pending", "resolved", ...liveStatuses, "accepted", "rejected", "withdrawn", "expired", "closed"].includes(status)) {
    throw new ApiError(400, "Choose a valid application status.");
  }
  const query = TeamApplication.find({
    ...(status === "pending" ? { status: { $in: liveStatuses } }
      : status === "resolved" ? { status: { $in: ["accepted", "rejected", "withdrawn", "expired", "closed"] } }
      : status ? { status: status as ApplicationStatus } : {}),
  }).sort({ createdAt: -1, _id: -1 }).limit(200).lean();
  const rows = await query;
  const teamIds = [...new Set(rows.map((row) => String(row.team)))];
  const studentIds = rows.map((row) => row.student).filter(Boolean);
  const [teams, students] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }).select("teamName teamCode status").lean(),
    Student.find({ _id: { $in: studentIds } }).select("fullName rollNumber email").lean(),
  ]);
  const teamMap = new Map(teams.map((team) => [String(team._id), team]));
  const studentMap = new Map(students.map((student) => [String(student._id), student]));
  const search = filters.get("q")?.trim().toLowerCase() ?? "";
  return rows.map((row) => {
    const student = row.student ? studentMap.get(String(row.student)) : undefined;
    const team = teamMap.get(String(row.team));
    return {
      id: String(row._id),
      registrationId: row.registrationId,
      status: row.status,
      message: row.message,
      createdAt: row.createdAt.toISOString(),
      decidedAt: row.decidedAt?.toISOString(),
      leaderDecision: row.leaderDecision,
      team: team ? { id: String(team._id), teamName: team.teamName, teamCode: team.teamCode, status: team.status } : null,
      student: student ? { id: String(row.student), ...studentSummary(student) } : null,
    };
  }).filter((row) => !search || [row.registrationId, row.student?.fullName, row.student?.rollNumber, row.student?.email, row.team?.teamName]
    .some((value) => value?.toLowerCase().includes(search)));
}

export async function getTeamApplication(id: string) {
  await connectDB();
  const application = await TeamApplication.findById(id).lean();
  if (!application) throw new ApiError(404, "Team application not found.");
  const [team, student] = await Promise.all([
    Team.findById(application.team).populate<{ leader: { fullName: string; rollNumber: string } | null }>(
      { path: "leader", model: Student, select: "fullName rollNumber" }).lean(),
    application.student ? Student.findById(application.student).lean() : null,
  ]);
  const memberDocs = team ? await Student.find({ _id: { $in: team.members } }).select("fullName rollNumber").lean() : [];
  return {
    id: String(application._id),
    registrationId: application.registrationId,
    status: application.status,
    message: application.message,
    closedReason: application.closedReason,
    createdAt: application.createdAt.toISOString(),
    verifiedBy: application.verifiedBy,
    verifiedAt: application.verifiedAt?.toISOString(),
    decidedBy: application.decidedBy,
    decidedAt: application.decidedAt?.toISOString(),
    leaderDecision: application.leaderDecision,
    team: team ? {
      id: String(team._id), teamName: team.teamName, teamCode: team.teamCode,
      status: team.status, recruitmentStatus: team.recruitmentStatus,
      memberCount: team.members.length, capacity: agenticTeamCapacity,
      leaderName: (team as { leader?: { fullName?: string } }).leader?.fullName ?? null,
      members: memberDocs.map((member) => ({ id: String(member._id), fullName: member.fullName, rollNumber: member.rollNumber })),
    } : null,
    student: application.student ? {
      id: String(application.student),
      ...studentSummary(student ?? null),
      awaitingTeam: await Registration.exists({ student: application.student, event: showcase, status: "awaiting_team" }).then(Boolean),
    } : null,
  };
}

async function lockApplication(id: string, session: ClientSession) {
  const application = await TeamApplication.findById(id).session(session);
  if (!application) throw new ApiError(404, "Team application not found.");
  return application;
}

export async function decideTeamApplication(id: string, decision: ApplicationDecision) {
  await managementTransaction(async (session) => {
    const application = await lockApplication(id, session);
    if (!liveStatuses.includes(application.status)) {
      throw new ApiError(409, "This application has already been resolved.");
    }
    const actor = adminEmail() ?? "admin";

    if (decision.action === "verify") {
      if (application.status !== "pending_verification") {
        throw new ApiError(409, "This application is already awaiting a leader decision.");
      }
      application.status = "pending_decision";
      application.verifiedBy = actor;
      application.verifiedAt = new Date();
      await application.save({ session });
      if (application.student) {
        await RegistrationAudit.create([{
          student: application.student, actor, action: "Team application applicant verified",
          application: application._id, team: application.team,
        }], { session });
      }
      return;
    }

    if (decision.action === "reject") {
      application.status = "rejected";
      application.decidedBy = actor;
      application.decidedAt = new Date();
      application.leaderDecision = decision.leaderDecision ?? "rejected";
      await application.save({ session });
      if (application.student) {
        await OrganizerNotification.create([{
          kind: "application_rejected", student: application.student,
          team: application.team, application: application._id,
        }], { session });
        await RegistrationAudit.create([{
          student: application.student, actor, action: "Team application rejected",
          application: application._id, team: application.team,
          reason: decision.reason,
        }], { session });
      }
      return;
    }

    // approve
    if (application.status !== "pending_decision") {
      throw new ApiError(409, "Verify the applicant and record the leader's decision before approving.");
    }
    if (!application.student) {
      throw new ApiError(409, "The applicant identity could not be resolved. Ask the student to apply again with their registration ID.");
    }
    const emergency = decision.emergency;
    const cutoffs = cutoffsFromSettings(await getEventSettings(session));
    if (!emergency && Date.now() >= cutoffs.joining) {
      throw new ApiError(409, "The team joining deadline has passed. An organizer can record an emergency override with a reason.");
    }

    const student = await Student.findByIdAndUpdate(application.student, { $inc: { __v: 1 } }, { new: true, session });
    if (!student) throw new ApiError(404, "Student record not found.");

    const registration = await Registration.findOne({
      student: student._id, event: showcase, status: { $in: ["registered", "awaiting_team"] },
    }).session(session);
    if (!registration) throw new ApiError(409, "The applicant no longer has an eligible Skill Issue? registration.");

    const team = await Team.findById(application.team).session(session);
    if (!team || team.status !== "active") throw new ApiError(409, "This team is no longer active.");
    if (team.members.some((member) => member.equals(student._id))) {
      throw new ApiError(409, "The applicant already belongs to this team.");
    }

    // Switching teams is an actual departure and must complete before the
    // earlier departure deadline unless an emergency override is recorded.
    const current = await Team.findOne({ members: student._id, status: "active" }).session(session);
    if (current && !current._id.equals(team._id)) {
      if (!emergency && Date.now() >= cutoffs.departure) {
        throw new ApiError(409, "The team departure deadline has passed. An organizer can record an emergency override with a reason.");
      }
      const currentDoc = await Team.findById(current._id).session(session);
      if (!currentDoc) throw new ApiError(409, "The applicant's current team is no longer active.");
      await detachTeam(student._id, currentDoc, { emergency }, session);
    }

    // Atomic last-slot claim: only one approval can take the final place.
    const recruitmentFilter = emergency ? { $ne: "paused" } : "open";
    const joined = await Team.findOneAndUpdate(
      {
        _id: team._id,
        status: "active",
        [`members.${agenticTeamCapacity - 1}`]: { $exists: false },
        recruitmentStatus: recruitmentFilter,
      } as Record<string, unknown>,
      { $push: { members: student._id } },
      { new: true, session },
    );
    if (!joined) {
      const state = await Team.findById(team._id).select("members recruitmentStatus status").session(session).lean();
      if (!state || state.status !== "active") throw new ApiError(409, "This team is no longer active.");
      if (state.members.length >= agenticTeamCapacity) throw new ApiError(409, "This team just filled its last available slot.");
      throw new ApiError(409, "Recruitment for this team is not open.");
    }

    await Registration.updateOne(
      { _id: registration._id },
      { $set: { status: "registered", team: team._id } },
      { session },
    );

    // Joining a team closes every other outstanding application automatically.
    await TeamApplication.updateMany(
      { student: student._id, status: { $in: liveStatuses }, _id: { $ne: application._id } },
      { $set: { status: "closed", closedReason: "Joined another team" } },
      { session },
    );

    application.status = "accepted";
    application.decidedBy = actor;
    application.decidedAt = new Date();
    application.leaderDecision = "accepted";
    await application.save({ session });

    await OrganizerNotification.create([{
      kind: "application_accepted", student: student._id, team: team._id, application: application._id,
    }], { session });
    await OrganizerNotification.create([{
      kind: "team_joined", student: student._id, team: team._id, application: application._id,
      note: "Confirm the student has been informed they joined the team.",
    }], { session });
    await RegistrationAudit.create([{
      student: student._id, actor, action: "Team application approved — joined project team",
      application: application._id, team: team._id, reason: emergency?.reason,
    }], { session });
  });
}

export async function listRecruitmentTeams() {
  await connectDB();
  const teams = await Team.find({ status: "active" }).sort({ teamName: 1 })
    .populate<{ leader: { fullName: string; rollNumber: string } | null }>(
      { path: "leader", model: Student, select: "fullName rollNumber" }).lean();
  const cutoffs = await getDeadlineCutoffs();
  return {
    joiningOpen: Date.now() < cutoffs.joining,
    joiningCutoff: cutoffs.joining,
    teams: teams.map((team) => ({
      id: String(team._id),
      teamName: team.teamName,
      teamCode: team.teamCode,
      leaderName: team.leader?.fullName ?? "Team leader",
      memberCount: team.members.length,
      capacity: agenticTeamCapacity,
      slotsAvailable: Math.max(0, agenticTeamCapacity - team.members.length),
      recruitmentStatus: team.recruitmentStatus ?? "closed",
      status: team.status,
      full: team.members.length >= agenticTeamCapacity,
    })),
  };
}

export async function setTeamRecruitment(id: string, input: RecruitmentStatusInput) {
  await managementTransaction(async (session) => {
    const team = await Team.findById(id).session(session);
    if (!team || team.status !== "active") throw new ApiError(404, "Active team not found.");
    const emergency = input.emergency;
    if (input.status === "open" && !emergency) {
      const cutoffs = cutoffsFromSettings(await getEventSettings(session));
      if (Date.now() >= cutoffs.joining) {
        throw new ApiError(409, "The team joining deadline has passed.");
      }
    }
    team.recruitmentStatus = input.status;
    team.recruitmentUpdatedAt = new Date();
    team.recruitmentUpdatedBy = adminEmail() ?? "admin";
    await team.save({ session });
    await RegistrationAudit.create([{
      student: team.leader, actor: adminEmail() ?? "admin",
      action: `Set team recruitment to ${input.status}`, team: team._id, reason: emergency?.reason,
    }], { session });
  });
}

export async function listAwaitingTeam() {
  await connectDB();
  const rows = await Registration.find({ event: showcase, status: "awaiting_team" })
    .sort({ updatedAt: -1 }).limit(300)
    .populate<{ student: ({ fullName: string; rollNumber: string; email: string; phone: string } & { _id: Types.ObjectId }) | null }>(
      { path: "student", model: Student }).lean();
  return rows.map((row) => ({
    registrationId: row.registrationId,
    student: row.student ? { id: String(row.student._id), ...studentSummary(row.student) } : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listNotifications(status: string | null) {
  if (status && status !== "pending" && status !== "completed") throw new ApiError(400, "Choose a valid notification status.");
  await connectDB();
  const rows = await OrganizerNotification.find(status ? { status: status as "pending" | "completed" } : {})
    .sort({ createdAt: -1, _id: -1 }).limit(200).lean();
  const studentIds = [...new Set(rows.map((row) => String(row.student)))];
  const teamIds = [...new Set(rows.map((row) => row.team).filter(Boolean).map(String))];
  const [students, teams] = await Promise.all([
    Student.find({ _id: { $in: studentIds } }).select("fullName rollNumber").lean(),
    Team.find({ _id: { $in: teamIds } }).select("teamName").lean(),
  ]);
  const studentMap = new Map(students.map((student) => [String(student._id), student]));
  const teamMap = new Map(teams.map((team) => [String(team._id), team]));
  return rows.map((row) => ({
    id: String(row._id),
    kind: row.kind,
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString(),
    student: studentMap.get(String(row.student))
      ? { id: String(row.student), fullName: studentMap.get(String(row.student))!.fullName, rollNumber: studentMap.get(String(row.student))!.rollNumber }
      : null,
    team: row.team ? { id: String(row.team), teamName: teamMap.get(String(row.team))?.teamName ?? "Team" } : null,
  }));
}

export async function completeNotification(id: string) {
  await connectDB();
  const updated = await OrganizerNotification.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: "completed", completedBy: adminEmail() ?? "admin", completedAt: new Date() } },
    { new: true },
  );
  if (!updated) {
    const exists = await OrganizerNotification.exists({ _id: id });
    if (!exists) throw new ApiError(404, "Notification not found.");
    throw new ApiError(409, "This notification is already completed.");
  }
}

export async function applicationsCsv(filters: URLSearchParams) {
  const rows = await listTeamApplications(filters);
  const cell = (value: string | null | undefined) => {
    const text = value ?? "";
    const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const headings = ["Application ID", "Registration ID", "Applicant", "Roll number", "Email", "Team", "Team code",
    "Status", "Leader decision", "Message", "Applied at (UTC)", "Resolved at (UTC)"];
  const data = rows.map((row) => [
    row.id, row.registrationId, row.student?.fullName, row.student?.rollNumber, row.student?.email,
    row.team?.teamName, row.team?.teamCode, row.status, row.leaderDecision ?? "", row.message ?? "",
    row.createdAt, row.decidedAt ?? "",
  ]);
  return [headings, ...data].map((values) => values.map(cell).join(",")).join("\r\n");
}

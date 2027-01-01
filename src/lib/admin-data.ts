import type { Types } from "mongoose";
import Student from "@/models/Student";
import Team from "@/models/Team";
import Registration, { type StoredAcademicDetails } from "@/models/Registration";
import connectDB from "./mongodb";
import { eventSlugs, events, institution, type EventSlug } from "./events";
import { ApiError } from "./http";
import { toPublicEvent, toStoredEvent } from "./registration-data";
import { getStudentManagement, manageStudent } from "./student-management";
import TeamApplication from "@/models/TeamApplication";
import { agenticTeamCapacity } from "./events";
import { generateRollNumber, rollNumberPrefix } from "./registration-options";
import { managementProfileSchema } from "./management-validation";
import type { ParticipantEdit } from "./validation";

type StudentRecord = {
  _id: Types.ObjectId;
  fullName: string;
  email: string;
  phone: string;
  college?: string;
  course?: StoredAcademicDetails["course"];
  branch: string;
  semesterOrYear?: string;
  semester?: number;
  batch?: string;
  rollNumber: string;
};

function studentData(student: StudentRecord | null, academics?: Partial<StoredAcademicDetails>, rollNumber?: string) {
  if (!student) return null;
  return {
    _id: String(student._id),
    fullName: student.fullName,
    email: student.email,
    phone: student.phone,
    college: student.college ?? institution,
    course: academics?.course ?? student.course ?? null,
    branch: academics?.branch ?? student.branch,
    batch: academics?.batch ?? student.batch ?? null,
    semester: academics?.semester ?? null,
    semesterOrYear: academics?.semester ? `Semester ${academics.semester}` :
      student.semesterOrYear ?? (student.semester ? `Semester ${student.semester}` : student.batch ?? ""),
    rollNumber: rollNumber ?? student.rollNumber,
  };
}

type TeamSummary = { _id: Types.ObjectId; teamName: string; teamCode: string };

export async function listRegistrations(filters: URLSearchParams, limit?: number) {
  await connectDB();
  // Register referenced models before Mongoose resolves the populate calls.
  const event = filters.get("event");
  if (event && !(eventSlugs as readonly string[]).includes(event)) {
    throw new ApiError(400, "Choose a valid competition.");
  }
  const status = filters.get("status");
  if (status && status !== "registered" && status !== "cancelled" && status !== "awaiting_team") {
    throw new ApiError(400, "Choose a valid participation status.");
  }
  const query = Registration.find({
    ...(event && { event: toStoredEvent(event as EventSlug) }),
    ...(status === "awaiting_team" ? { status: "awaiting_team" as const }
      : status ? { status: status as "registered" | "cancelled" } : {}),
  })
    .sort({ createdAt: -1, _id: -1 })
    .populate<{ student: StudentRecord | null; team: TeamSummary | null }>([
      { path: "student", model: Student },
      { path: "team", model: Team, select: "teamName teamCode" },
    ]);
  if (limit) query.limit(limit);
  const rows = await query.lean();

  const filter = (name: string) => filters.get(name)?.trim().slice(0, 200).toLowerCase() ?? "";
  const search = filter("q");
  const course = filter("course");
  const branch = filter("branch");
  const batch = filter("batch");
  const college = filter("college");
  const semester = filter("semester");

  return rows.map((row) => ({
    _id: String(row._id),
    event: toPublicEvent(row.event),
    registrationId: row.registrationId,
    status: row.status === "awaiting_team" ? "awaiting_team" : row.status === "cancelled" ? "cancelled" : "registered",
    createdAt: row.createdAt.toISOString(),
    student: studentData(row.student, row.academics, row.rollNumber),
    team: row.team ? { ...row.team, _id: String(row.team._id) } : null,
  })).filter(({ student, registrationId }) => {
    const available = [registrationId, student?.fullName, student?.email, student?.phone, student?.rollNumber];
    return (!search || available.some((value) => value?.toLowerCase().includes(search))) &&
      (!course || student?.course?.toLowerCase() === course) &&
      (!branch || student?.branch.toLowerCase().includes(branch)) &&
      (!batch || student?.batch?.toLowerCase() === batch) &&
      (!college || student?.college.toLowerCase().includes(college)) &&
      (!semester || student?.semesterOrYear.toLowerCase().includes(semester));
  });
}

export async function adminStats() {
  await connectDB();
  const active = { $ne: "cancelled" } as const;
  const [participants, totalRegistrations, withdrawnRegistrations, totalTeams, cancelledTeams,
    agenticParticipants, dsaRegistrations, englishRegistrations, recent,
    awaitingTeam, recruitingTeams, pausedRecruitment, fullTeams, pendingApplications] =
    await Promise.all([
      Registration.distinct("student", { status: active }),
      Registration.countDocuments({ status: active }),
      Registration.countDocuments({ status: "cancelled" }),
      Team.countDocuments({ status: active }),
      Team.countDocuments({ status: "cancelled" }),
      Registration.countDocuments({ event: "agentic-ai", status: active }),
      Registration.countDocuments({ event: "dsa", status: active }),
      Registration.countDocuments({ event: "english-speaking", status: active }),
      listRegistrations(new URLSearchParams(), 8),
      Registration.countDocuments({ event: "agentic-ai", status: "awaiting_team" }),
      Team.countDocuments({ status: "active", recruitmentStatus: "open" }),
      Team.countDocuments({ status: "active", recruitmentStatus: "paused" }),
      Team.countDocuments({ status: "active", [`members.${agenticTeamCapacity - 1}`]: { $exists: true } }),
      TeamApplication.countDocuments({ status: { $in: ["pending_verification", "pending_decision"] } }),
    ]);
  return {
    uniqueParticipants: participants.length,
    totalRegistrations,
    withdrawnRegistrations,
    totalTeams,
    cancelledTeams,
    agenticParticipants,
    dsaRegistrations,
    englishRegistrations,
    recent,
    awaitingTeam,
    recruitingTeams,
    pausedRecruitmentTeams: pausedRecruitment,
    fullTeams,
    pendingApplications,
  };
}

export async function listTeams() {
  await connectDB();
  const teams = await Team.find().sort({ createdAt: -1 }).populate<{
    leader: StudentRecord | null;
    members: StudentRecord[];
    formerMembers?: StudentRecord[];
  }>([
    { path: "leader", model: Student },
    { path: "members", model: Student },
    { path: "formerMembers", model: Student },
  ]).lean();
  return teams.map((team) => ({
    _id: String(team._id),
    teamName: team.teamName,
    teamCode: team.teamCode,
    leader: studentData(team.leader),
    members: (team.status === "cancelled" && team.formerMembers ? team.formerMembers : team.members)
      .map((member) => studentData(member)).filter((student) => student !== null),
    createdAt: team.createdAt.toISOString(),
    status: team.status,
  }));
}

export async function editRegistration(id: string, { rollNumber, ...draft }: ParticipantEdit) {
  await connectDB();
  const registration = await Registration.findById(id).select("student rollNumber").lean();
  if (!registration) throw new ApiError(404, "Registration not found.");
  const studentId = String(registration.student);
  const { profile } = await getStudentManagement(studentId);
  const { id: _id, rollNumber: existingRoll, ...previous } = profile;
  const next = { ...previous, ...draft };
  const prefix = rollNumberPrefix(next.branch, next.college);
  const digits = rollNumber.slice(1, 3);
  if (rollNumber !== (registration.rollNumber ?? existingRoll) && prefix !== null &&
      (!/^\d{2}$/.test(digits) || generateRollNumber(prefix, digits, next.batch) !== rollNumber)) {
    throw new ApiError(400, "Enter a roll number that matches the selected branch and batch.");
  }
  const rollNumberInput = rollNumber === (registration.rollNumber ?? existingRoll) ? { mode: "keep" } :
    prefix === null ? { mode: "manual", rollNumber } : { mode: "generated", studentNumber: digits };
  const parsed = managementProfileSchema.safeParse({ ...next, rollNumberInput });
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
  const updated = (await manageStudent(studentId, { kind: "profile", profile: parsed.data })).profile;
  return {
    _id, fullName: updated.fullName, email: updated.email, phone: updated.phone, college: updated.college,
    course: updated.course || null, branch: updated.branch, batch: updated.batch || null,
    semester: updated.semester || null, semesterOrYear: updated.semester ? "Semester " + updated.semester : "",
    rollNumber: updated.rollNumber,
  };
}

function csvCell(value: string | null | undefined) {
  const text = value ?? "";
  const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function registrationsCsv(filters: URLSearchParams) {
  const registrations = await listRegistrations(filters);
  const headings = ["Registration ID", "Competition", "Status", "Full name", "Email", "Phone", "College",
    "Branch", "Semester", "Roll number", "Team", "Team code", "Registered at (UTC)", "Course", "Batch"];
  const rows = registrations.map(({ registrationId, event, status, student, team, createdAt }) => [
    registrationId, events[event].title, status === "cancelled" ? "Withdrawn" : "Active", student?.fullName, student?.email, student?.phone,
    student?.college, student?.branch, student?.semesterOrYear, student?.rollNumber, team?.teamName,
    team?.teamCode, createdAt, student?.course, student?.batch,
  ]);
  return [headings, ...rows].map((values) => values.map(csvCell).join(",")).join("\r\n");
}

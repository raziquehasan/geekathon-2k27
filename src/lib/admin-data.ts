import type { Types } from "mongoose";
import Student from "@/models/Student";
import Team from "@/models/Team";
import Registration, { type StoredAcademicDetails } from "@/models/Registration";
import connectDB from "./mongodb";
import { eventSlugs, events, institution, type EventSlug } from "./events";
import { ApiError, hasMongoCode } from "./http";
import { matchingStudents, registrationDatabase, toPublicEvent, toStoredEvent } from "./registration-data";
import { semestersByCourse, semestersForCourse } from "./registration-options";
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
  const query = Registration.find(event ? { event: toStoredEvent(event as EventSlug) } : {})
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
    status: row.status,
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
  const [participants, totalRegistrations, totalTeams, agenticParticipants, dsaRegistrations, englishRegistrations, recent] =
    await Promise.all([
      Registration.distinct("student"),
      Registration.countDocuments(),
      Team.countDocuments(),
      Registration.countDocuments({ event: "agentic-ai" }),
      Registration.countDocuments({ event: "dsa" }),
      Registration.countDocuments({ event: "english-speaking" }),
      listRegistrations(new URLSearchParams(), 8),
    ]);
  return {
    uniqueParticipants: participants.length,
    totalRegistrations,
    totalTeams,
    agenticParticipants,
    dsaRegistrations,
    englishRegistrations,
    recent,
  };
}

export async function listTeams() {
  await connectDB();
  const teams = await Team.find().sort({ createdAt: -1 }).populate<{
    leader: StudentRecord | null;
    members: StudentRecord[];
  }>([
    { path: "leader", model: Student },
    { path: "members", model: Student },
  ]).lean();
  return teams.map((team) => ({
    _id: String(team._id),
    teamName: team.teamName,
    teamCode: team.teamCode,
    leader: studentData(team.leader),
    members: team.members.map((member) => studentData(member)).filter((student) => student !== null),
    createdAt: team.createdAt.toISOString(),
    status: team.status,
  }));
}

export async function editRegistration(id: string, { course, branch, batch, semester, rollNumber, ...participant }: ParticipantEdit) {
  const mongoose = await registrationDatabase();
  try {
    return await mongoose.connection.transaction(async (session) => {
      const registration = await Registration.findById(id).session(session);
      if (!registration) throw new ApiError(404, "Registration not found.");
      const existing = await Student.findById(registration.student).session(session);
      if (!existing) throw new ApiError(404, "Participant not found.");
      const nextSemester = semester ?? registration.academics?.semester;
      const nextCourse = course ?? registration.academics?.course ?? existing.course;
      if (nextSemester && !semestersForCourse(nextCourse).includes(nextSemester)) {
        throw new ApiError(400, "Select a semester available for the participant's course.");
      }
      const rollChanged = rollNumber !== (registration.rollNumber ?? existing.rollNumber);
      const nextRollNumber = rollChanged ? rollNumber : existing.rollNumber;
      const { collegeKey, rollNumberKey, emailMatch, rollMatches } = await matchingStudents({ ...participant, course: nextCourse, rollNumber: nextRollNumber }, session, registration.student);
      if (emailMatch || rollMatches.length) throw new ApiError(409, "The email or college roll number belongs to another participant.");
      if (existing.course && course && existing.course !== course) {
        const otherEntries = { student: existing._id, _id: { $ne: registration._id } };
        const incompatibleSemester = await Registration.exists({
          ...otherEntries, "academics.semester": { $exists: true, $nin: semestersByCourse[course] },
        }).session(session);
        if (incompatibleSemester) throw new ApiError(400, "Another registration has a semester outside the selected course.");
        await Registration.updateMany(otherEntries, { $set: { "academics.course": course } }, { session });
      }
      const student = await Student.findByIdAndUpdate(registration.student, {
        $set: { ...participant, collegeKey, ...(rollChanged && { rollNumber }), ...(existing.course && { course: nextCourse, rollNumberKey }) },
      }, { new: true, runValidators: true, session }).lean();
      if (!student) throw new ApiError(404, "Participant not found.");
      for (const [field, value] of Object.entries({ course, branch, batch, semester })) {
        if (value !== undefined) registration.set(`academics.${field}`, value);
      }
      if (registration.isModified("academics")) await registration.save({ session });
      if (rollChanged) {
        await Registration.updateMany({ student: existing._id, rollNumber: { $exists: true } }, { $set: { rollNumber } }, { session });
      }
      return studentData(student, registration.academics, rollChanged ? rollNumber : registration.rollNumber);
    });
  } catch (error) {
    if (hasMongoCode(error, 11000)) throw new ApiError(409, "The email or college roll number belongs to another participant.");
    throw error;
  }
}

export async function deleteRegistration(id: string) {
  const mongoose = await registrationDatabase();
  await mongoose.connection.transaction(async (session) => {
    const registration = await Registration.findById(id).session(session);
    if (!registration) throw new ApiError(404, "Registration not found.");
    await Student.updateOne({ _id: registration.student }, { $inc: { __v: 1 } }, { session });

    if (registration.team) {
      const team = await Team.findById(registration.team).session(session);
      if (team) {
        const members = team.members.filter((member) => !member.equals(registration.student));
        if (!members.length) {
          await team.deleteOne({ session });
        } else {
          team.members = members;
          if (team.leader.equals(registration.student)) team.leader = members[0];
          await team.save({ session });
        }
      }
    }

    await registration.deleteOne({ session });
    const hasRegistrations = await Registration.exists({ student: registration.student }).session(session);
    const hasTeams = await Team.exists({
      $or: [{ members: registration.student }, { leader: registration.student }],
    }).session(session);
    if (!hasRegistrations && !hasTeams) await Student.deleteOne({ _id: registration.student }, { session });
  });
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
    registrationId, events[event].title, status, student?.fullName, student?.email, student?.phone,
    student?.college, student?.branch, student?.semesterOrYear, student?.rollNumber, team?.teamName,
    team?.teamCode, createdAt, student?.course, student?.batch,
  ]);
  return [headings, ...rows].map((values) => values.map(csvCell).join(",")).join("\r\n");
}

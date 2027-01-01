import { requireAdmin } from "@/lib/auth";
import {
  adminStats, editRegistration, listRegistrations, listTeams, registrationsCsv,
} from "@/lib/admin-data";
import { ApiError, apiSuccess, readBody, requireObjectId, respond } from "@/lib/http";
import { serializeCoreTeamMember } from "@/lib/core-team";
import connectDB from "@/lib/mongodb";
import { getEventSettings, settingsId } from "@/lib/public-data";
import { registrationDatabase } from "@/lib/registration-data";
import {
  announcementSchema, coreTeamMemberPatchSchema, coreTeamMemberSchema, participantEditSchema,
  problemSchema, siteSettingsSchema,
} from "@/lib/validation";
import Announcement from "@/models/Announcement";
import CoreTeamMember from "@/models/CoreTeamMember";
import EventSettings from "@/models/EventSettings";
import ProblemStatement from "@/models/ProblemStatement";
import Team from "@/models/Team";
import { getManagementRequests, resolveManagementRequest } from "@/lib/management-requests";
import { applicationDecisionSchema, managementActionSchema, recruitmentStatusSchema, requestDecisionSchema } from "@/lib/management-validation";
import {
  applicationsCsv, completeNotification, decideTeamApplication, getTeamApplication,
  listAwaitingTeam, listNotifications, listRecruitmentTeams, listTeamApplications, setTeamRecruitment,
} from "@/lib/recruitment";
import { adminEmail } from "@/lib/auth";
import SettingsAudit from "@/models/SettingsAudit";
import { deadlineFields } from "@/lib/events";
import { getStudentManagement, manageStudent, searchStudents, withdrawRegistration } from "@/lib/student-management";

type Context = { params: Promise<{ resource: string[] }> };

function missingRoute(): never {
  throw new ApiError(404, "This admin resource could not be found.");
}

export async function GET(request: Request, context: Context) {
  return respond(async () => {
    await requireAdmin(request);
    const { resource: [name, second, ...extra] } = await context.params;
    const filters = new URL(request.url).searchParams;
    if (name === "student-management" && !extra.length) {
      if (!second) return apiSuccess(await searchStudents(filters.get("q") ?? ""));
      requireObjectId(second);
      return apiSuccess(await getStudentManagement(second));
    }
    if (name === "registrations" && second === "export" && !extra.length) {
      return new Response(await registrationsCsv(filters), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="geekathon-registrations.csv"',
          "Cache-Control": "no-store",
        },
      });
    }
    if (name === "team-applications" && second === "export" && !extra.length) {
      return new Response(await applicationsCsv(filters), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="geekathon-team-applications.csv"',
          "Cache-Control": "no-store",
        },
      });
    }
    if (name === "team-applications" && second && !extra.length) {
      requireObjectId(second);
      return apiSuccess(await getTeamApplication(second));
    }
    if (second) return missingRoute();
    switch (name) {
      case "stats": return apiSuccess(await adminStats());
      case "registrations": return apiSuccess(await listRegistrations(filters));
      case "teams": return apiSuccess(await listTeams());
      case "change-requests": return apiSuccess(await getManagementRequests(filters.get("status"), filters.get("page")));
      case "team-applications": return apiSuccess(await listTeamApplications(filters));
      case "team-recruitment": return apiSuccess(await listRecruitmentTeams());
      case "awaiting-team": return apiSuccess(await listAwaitingTeam());
      case "notifications": return apiSuccess(await listNotifications(filters.get("status")));
      case "settings": return apiSuccess(await getEventSettings());
      case "problems":
        await connectDB();
        return apiSuccess(await ProblemStatement.find().sort({ createdAt: -1 }).lean());
      case "announcements":
        await connectDB();
        return apiSuccess(await Announcement.find().sort({ createdAt: -1 }).lean());
      case "core-team":
        await connectDB();
        return apiSuccess((await CoreTeamMember.find().sort({ displayOrder: 1, createdAt: 1 }).lean())
          .map((member) => serializeCoreTeamMember(member)));
      default: return missingRoute();
    }
  });
}

export async function POST(request: Request, context: Context) {
  return respond(async () => {
    await requireAdmin(request);
    const { resource: [name, second] } = await context.params;
    if (second) return missingRoute();
    if (name === "problems") {
      const problem = await readBody(request, problemSchema);
      await connectDB();
      return apiSuccess(await ProblemStatement.create(problem), 201);
    }
    if (name === "announcements") {
      const announcement = await readBody(request, announcementSchema);
      await connectDB();
      return apiSuccess(await Announcement.create(announcement), 201);
    }
    if (name === "core-team") {
      const member = await readBody(request, coreTeamMemberSchema);
      await connectDB();
      if (member.displayOrder === undefined) member.displayOrder = await CoreTeamMember.countDocuments();
      const created = await CoreTeamMember.create(member);
      return apiSuccess(serializeCoreTeamMember(created.toObject()), 201);
    }
    return missingRoute();
  });
}

export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    await requireAdmin(request);
    const { resource: [name, id, ...extra] } = await context.params;
    if (!id || extra.length) return missingRoute();
    requireObjectId(id);
    if (name === "student-management") return apiSuccess(await manageStudent(id, await readBody(request, managementActionSchema)));
    if (name === "change-requests") {
      await resolveManagementRequest(id, await readBody(request, requestDecisionSchema));
      return apiSuccess(null);
    }
    if (name === "team-applications") {
      await decideTeamApplication(id, await readBody(request, applicationDecisionSchema));
      return apiSuccess(null);
    }
    if (name === "team-recruitment") {
      await setTeamRecruitment(id, await readBody(request, recruitmentStatusSchema));
      return apiSuccess(null);
    }
    if (name === "notifications") {
      await completeNotification(id);
      return apiSuccess(null);
    }
    if (name === "registrations") return apiSuccess(await editRegistration(id, await readBody(request, participantEditSchema)));
    if (name === "problems") {
      const data = await readBody(request, problemSchema);
      await connectDB();
      const updated = await ProblemStatement.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
      if (!updated) throw new ApiError(404, "Problem statement not found.");
      return apiSuccess(updated);
    }
    if (name === "announcements") {
      const data = await readBody(request, announcementSchema);
      await connectDB();
      const updated = await Announcement.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
      if (!updated) throw new ApiError(404, "Announcement not found.");
      return apiSuccess(updated);
    }
    if (name === "core-team") {
      const data = await readBody(request, coreTeamMemberPatchSchema);
      const update = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
      if (!Object.keys(update).length) throw new ApiError(400, "No changes provided.");
      await connectDB();
      const updated = await CoreTeamMember.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();
      if (!updated) throw new ApiError(404, "Core team member not found.");
      return apiSuccess(serializeCoreTeamMember(updated));
    }
    return missingRoute();
  });
}

export async function DELETE(request: Request, context: Context) {
  return respond(async () => {
    await requireAdmin(request);
    const { resource: [name, id, ...extra] } = await context.params;
    if (!id || extra.length) return missingRoute();
    requireObjectId(id);
    if (name === "registrations") {
      await withdrawRegistration(id);
      return apiSuccess(null);
    }
    if (name === "problems") {
      const mongoose = await registrationDatabase();
      await mongoose.connection.transaction(async (session) => {
        const result = await ProblemStatement.deleteOne({ _id: id }, { session });
        if (!result.deletedCount) throw new ApiError(404, "Problem statement not found.");
        await Team.updateMany({ problemStatement: id }, { $set: { problemStatement: null } }, { session });
      });
      return apiSuccess(null);
    }
    if (name === "announcements") {
      await connectDB();
      const result = await Announcement.deleteOne({ _id: id });
      if (!result.deletedCount) throw new ApiError(404, "Announcement not found.");
      return apiSuccess(null);
    }
    if (name === "core-team") {
      await connectDB();
      const result = await CoreTeamMember.deleteOne({ _id: id });
      if (!result.deletedCount) throw new ApiError(404, "Core team member not found.");
      return apiSuccess(null);
    }
    return missingRoute();
  });
}

export async function PUT(request: Request, context: Context) {
  return respond(async () => {
    await requireAdmin(request);
    const { resource: [name, second] } = await context.params;
    if (name !== "settings" || second) return missingRoute();
    const data = await readBody(request, siteSettingsSchema);
    await connectDB();
    const { events, showcase, deadlines, ...festival } = data;
    const competitionFields = Object.entries(events).flatMap(([slug, values]) =>
      Object.entries(values).map(([field, value]) => [`events.${slug}.${field}`, value]),
    );
    const showcaseFields = Object.entries(showcase).map(([field, value]) => [`showcase.${field}`, value]);
    const deadlineFieldsToSet = deadlines
      ? Object.fromEntries(deadlineFields.map(([key]) => [`deadlines.${key}`, deadlines[key] ?? ""]))
      : {};
    const mongoose = await registrationDatabase();
    await mongoose.connection.transaction(async (session) => {
      const previous = await EventSettings.findById(settingsId).session(session).lean();
      await EventSettings.updateOne(
        { _id: settingsId },
        {
          $set: {
            ...festival,
            ...Object.fromEntries([...competitionFields, ...showcaseFields]),
            ...deadlineFieldsToSet,
          },
        },
        { upsert: true, runValidators: true, session },
      );
      if (deadlines) {
        const changes = deadlineFields.flatMap(([key, label]) => {
          const before = previous?.deadlines?.[key] || "";
          const after = deadlines[key] ?? "";
          if (before === after) return [];
          return [{ field: `deadlines.${key} (${label})`, previous: before || "default", next: after || "default" }];
        });
        if (changes.length) {
          await SettingsAudit.create([{
            actor: adminEmail() ?? "admin",
            action: "Event deadlines updated",
            changes,
          }], { session });
        }
      }
    });
    return apiSuccess(await getEventSettings());
  });
}

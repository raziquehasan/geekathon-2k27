import { connection } from "next/server";
import type { ClientSession } from "mongoose";
import connectDB from "@/lib/mongodb";
import EventSettings from "@/models/EventSettings";
import ProblemStatement from "@/models/ProblemStatement";
import Announcement from "@/models/Announcement";
import CoreTeamMember from "@/models/CoreTeamMember";
import { serializeCoreTeamMember } from "./core-team";
import { defaultSettings, updateCompetitionTitle, type SiteSettings } from "./events";

export const settingsId = "geekathon-2k27";

export async function getEventSettings(session?: ClientSession): Promise<SiteSettings> {
  if (!session) await connection();
  await connectDB();
  const query = EventSettings.findById(settingsId);
  if (session) query.session(session);
  const settings = await query.lean();
  if (!settings) return defaultSettings;
  return {
    dates: settings.dates ?? defaultSettings.dates,
    datesConfirmed: settings.datesConfirmed ?? defaultSettings.datesConfirmed,
    schedule: settings.schedule ?? defaultSettings.schedule,
    events: {
      "agentic-ai": { ...defaultSettings.events["agentic-ai"], ...settings.events?.["agentic-ai"] },
      "dsa-challenge": { ...defaultSettings.events["dsa-challenge"], ...settings.events?.["dsa-challenge"] },
      "english-speaking": { ...defaultSettings.events["english-speaking"], ...settings.events?.["english-speaking"] },
    },
  };
}

function publicUpdateDate(item: object) {
  const updatedAt = "updatedAt" in item ? item.updatedAt : undefined;
  if (updatedAt instanceof Date && Number.isFinite(updatedAt.getTime())) return updatedAt.toISOString();
}

export async function getPublishedProblemStatements() {
  await connection();
  await connectDB();
  const problems = await ProblemStatement.find({ published: true }).sort({ updatedAt: -1 }).lean();
  return problems.map((item) => ({
    _id: String(item._id),
    title: item.title,
    description: item.description,
    category: item.category,
    requirements: item.requirements,
    expectedOutcome: item.expectedOutcome,
    published: item.published,
    updatedAt: publicUpdateDate(item),
  }));
}

export async function getPublishedAnnouncements() {
  await connection();
  await connectDB();
  const announcements = await Announcement.find({ published: true }).sort({ updatedAt: -1 }).lean();
  return announcements.map((item) => ({
    _id: String(item._id),
    title: updateCompetitionTitle(item.title),
    body: updateCompetitionTitle(item.body),
    published: item.published,
    updatedAt: publicUpdateDate(item),
  }));
}

export async function getVisibleCoreTeamMembers() {
  await connection();
  await connectDB();
  const members = await CoreTeamMember.find({ isVisible: true })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();
  return members.map((member) => serializeCoreTeamMember(member));
}

import { connection } from "next/server";
import type { ClientSession } from "mongoose";
import connectDB from "@/lib/mongodb";
import EventSettings from "@/models/EventSettings";
import ProblemStatement from "@/models/ProblemStatement";
import Announcement from "@/models/Announcement";
import CoreTeamMember from "@/models/CoreTeamMember";
import { serializeCoreTeamMember } from "./core-team";
import { formatEventDates, isEventDate, type EventDates } from "./event-dates";
import {
  defaultDeadlines, defaultSettings, eventSlugs, legacyShowcasePrizes, legacyShowcaseRules,
  updateCompetitionTitle, type DeadlineSettings, type SiteSettings,
} from "./events";

export const settingsId = "geekathon-2k27";

export async function getEventSettings(session?: ClientSession): Promise<SiteSettings> {
  if (!session) await connection();
  await connectDB();
  const query = EventSettings.findById(settingsId);
  if (session) query.session(session);
  const settings = await query.lean();
  if (!settings) return defaultSettings;
  const storedDates = settings.eventDates;
  const eventDates: EventDates = storedDates?.length === 2
    && storedDates.every(isEventDate) && storedDates[0] < storedDates[1]
    ? [storedDates[0], storedDates[1]]
    : defaultSettings.eventDates;
  const showcase = { ...defaultSettings.showcase, ...settings.showcase };
  const deadlines: DeadlineSettings = { ...defaultDeadlines, ...settings.deadlines };
  // The registration cutoff prefers an explicitly saved deadline, then the
  // legacy registrationDeadline field, then the built-in default.
  deadlines.registration = settings.deadlines?.registration || settings.registrationDeadline || defaultDeadlines.registration;
  return {
    dates: formatEventDates(eventDates),
    datesConfirmed: true,
    eventDates,
    venue: settings.venue || defaultSettings.venue,
    schedule: settings.schedule ?? defaultSettings.schedule,
    schedulePublished: settings.schedulePublished ?? defaultSettings.schedulePublished,
    registrationDeadline: settings.registrationDeadline ?? defaultSettings.registrationDeadline,
    deadlines,
    showcase,
    events: {
      "agentic-ai": { ...defaultSettings.events["agentic-ai"], ...settings.events?.["agentic-ai"] },
      "dsa-challenge": { ...defaultSettings.events["dsa-challenge"], ...settings.events?.["dsa-challenge"] },
      "english-speaking": { ...defaultSettings.events["english-speaking"], ...settings.events?.["english-speaking"] },
    },
  };
}

export async function getPublicEventSettings(): Promise<SiteSettings> {
  const settings = await getEventSettings();
  const events = { ...settings.events };
  if (!settings.schedulePublished) {
    for (const slug of eventSlugs) {
      events[slug] = { ...events[slug], date: "", startTime: "", endTime: "", dates: "", timing: "" };
    }
  }
  const agentic = { ...events["agentic-ai"] };
  if (agentic.rules === legacyShowcaseRules) agentic.rules = "";
  if (agentic.prizes === legacyShowcasePrizes) agentic.prizes = "";
  agentic.duration ||= defaultSettings.events["agentic-ai"].duration;
  events["agentic-ai"] = agentic;
  return { ...settings, schedule: settings.schedulePublished ? settings.schedule : "", events };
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
    title: updateCompetitionTitle(item.title),
    description: updateCompetitionTitle(item.description),
    category: updateCompetitionTitle(item.category),
    requirements: updateCompetitionTitle(item.requirements),
    expectedOutcome: updateCompetitionTitle(item.expectedOutcome),
    published: item.published,
    updatedAt: publicUpdateDate(item),
  }));
}

export async function getPublishedAnnouncements() {
  await connection();
  await connectDB();
  const announcements = await Announcement.find({ published: true }).sort({ updatedAt: -1 }).lean();
  return announcements.filter((item) => !supersededDateAnnouncement(item.title, item.body)).map((item) => ({
    _id: String(item._id),
    title: updateCompetitionTitle(item.title),
    body: updateCompetitionTitle(item.body),
    published: item.published,
    updatedAt: publicUpdateDate(item),
  }));
}

function supersededDateAnnouncement(title: string, body: string) {
  const proposalWindow = /\b(?:4(?:th)?\s*[-–—]\s*15(?:th)?\s*Jan(?:uary)?|Jan(?:uary)?\s+4(?:th)?\s*[-–—]\s*15(?:th)?)\b/i;
  const festivalDateTitle = /^(?:(?:geekathon(?: 2k27)?|festival|official)\s*[-–—:]?\s*)*(?:proposed\s+|tentative\s+)?event dates?\b/i;
  const pending = /\b(?:proposed|tentative|pending (?:event )?approval|to be announced|awaiting (?:event )?approval)\b/i;
  const festivalDatesPending = /\b(?:geekathon(?: 2k27)?|festival|event) dates?\b[^.\n]{0,75}\b(?:proposed|tentative|pending|to be announced|awaiting approval)\b/i;
  return proposalWindow.test(`${title} ${body}`)
    || (festivalDateTitle.test(title) && pending.test(`${title} ${body}`))
    || festivalDatesPending.test(title);
}

export async function getVisibleCoreTeamMembers() {
  await connection();
  await connectDB();
  const members = await CoreTeamMember.find({ isVisible: true })
    .sort({ displayOrder: 1, createdAt: 1 })
    .lean();
  return members.map((member) => serializeCoreTeamMember(member));
}

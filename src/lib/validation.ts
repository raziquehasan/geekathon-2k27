import { z } from "zod";
import { isGitHubUrl, isLinkedInUrl, isPhotoUrl } from "./core-team";
import { eventSlugs } from "./events";

const required = (max: number) => z.string().trim().min(1, "This field is required.").max(max);

export const participantSchema = z.object({
  fullName: required(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
  phone: z.string().trim().max(40)
    .transform((value) => value.replace(/[\s()-]/g, "").replace(/^\+91(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.")),
  college: required(160),
  branch: required(100),
  semesterOrYear: required(40),
  rollNumber: required(80).transform((value) => value.toUpperCase()),
});

export type ParticipantInput = z.input<typeof participantSchema>;

export const individualSchema = participantSchema.extend({
  event: z.enum(["dsa-challenge", "english-speaking"]),
});

export const createTeamSchema = participantSchema.extend({ teamName: required(60) });
export const joinTeamSchema = participantSchema.extend({
  teamCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{5,32}$/, "Enter a valid team code."),
});

const competitionSettingsSchema = z.object({
  registrationOpen: z.boolean(),
  dates: z.string().trim().max(100),
  timing: z.string().trim().max(160),
  venue: required(160),
  rules: z.string().trim().max(6000),
  duration: z.string().trim().max(160),
  judgingCriteria: z.string().trim().max(6000),
  prizes: z.string().trim().max(3000),
});

export const siteSettingsSchema = z.object({
  dates: required(100),
  datesConfirmed: z.boolean(),
  schedule: z.string().trim().max(8000),
  events: z.record(z.enum(eventSlugs), competitionSettingsSchema),
});

export const problemSchema = z.object({
  title: required(160),
  description: required(8000),
  category: required(120),
  requirements: z.string().trim().max(6000),
  expectedOutcome: z.string().trim().max(6000),
  published: z.boolean(),
}).superRefine((problem, ctx) => {
  if (!problem.published) return;
  for (const field of ["requirements", "expectedOutcome"] as const) {
    if (!problem[field]) ctx.addIssue({ code: "custom", path: [field], message: "Complete this field before publishing." });
  }
});

export const announcementSchema = z.object({
  title: required(160),
  body: required(8000),
  published: z.boolean(),
});

const optionalUrl = (validator: (value: string) => boolean, message: string) =>
  z.string().trim().max(2048).nullable()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || validator(value), { message })
    .optional();

export const coreTeamMemberSchema = z.object({
  fullName: required(120),
  batch: required(40),
  role: required(120),
  photoUrl: optionalUrl(isPhotoUrl, "Enter a valid profile photo URL."),
  linkedinUrl: optionalUrl(isLinkedInUrl, "Enter a valid LinkedIn profile URL."),
  githubUrl: optionalUrl(isGitHubUrl, "Enter a valid GitHub profile URL."),
  displayOrder: z.number().int().min(0).max(9999).optional(),
  isVisible: z.boolean().optional(),
});

export const coreTeamMemberPatchSchema = coreTeamMemberSchema.partial();

import { z } from "zod";
import { isGitHubUrl, isLinkedInUrl, isPhotoUrl } from "./core-team";
import { eventSlugs } from "./events";
import { generateRollNumber, registrationOptions, rollNumberPrefix, semestersByCourse, semestersForCourse } from "./registration-options";

const required = (max: number) => z.string().trim().min(1, "This field is required.").max(max);

const participantDetailsSchema = z.object({
  fullName: required(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
  phone: z.string().trim().max(40)
    .transform((value) => value.replace(/[\s()-]/g, "").replace(/^\+91(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.")),
  college: required(160),
});

const academicDetailsSchema = z.object({
  course: z.enum(registrationOptions.course, "Select a course from the list."),
  branch: z.enum(registrationOptions.branch, "Select a branch from the list."),
  batch: z.enum(registrationOptions.batch, "Select your admission year from the list."),
  semester: z.enum(semestersByCourse["B.Tech"], "Select your semester."),
});

const participantSchema = participantDetailsSchema.extend(academicDetailsSchema.shape)
  .refine(({ course, semester }) => semestersForCourse(course).includes(semester), {
    path: ["semester"],
    message: "Select a semester available for your course.",
  });
const historicalRollNumber = required(80).transform((value) => value.toUpperCase());
const manualRollNumber = required(80)
  .transform((value) => value.normalize("NFKC").toUpperCase())
  .pipe(z.string().max(80).regex(/^[\p{L}\p{N}][\p{L}\p{N} ./_-]*[\p{L}\p{N}]$|^[\p{L}\p{N}]$/u,
    "Enter your complete official roll number using letters, digits, spaces, periods, slashes, hyphens, or underscores."));
const studentNumber = z.string().regex(/^\d{2}$/, "Enter exactly two digits.");
const teamName = required(60);
const teamCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{5,32}$/, "Enter a valid team code.");

export const participantEditSchema = participantDetailsSchema.extend({ ...academicDetailsSchema.partial().shape, rollNumber: historicalRollNumber });

export type AcademicDetails = z.output<typeof academicDetailsSchema>;
export type Participant = z.output<typeof participantSchema> & { rollNumber: string };
export type ParticipantEdit = z.output<typeof participantEditSchema>;

const legacyParticipantSchema = participantSchema.safeExtend({ rollNumber: historicalRollNumber });
export const individualSchema = legacyParticipantSchema.safeExtend({
  event: z.enum(["dsa-challenge", "english-speaking"]),
});

export const createTeamSchema = legacyParticipantSchema.safeExtend({ teamName });
export const joinTeamSchema = legacyParticipantSchema.safeExtend({ teamCode });

export const agenticDetailsSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("create-team"), teamName }),
  z.strictObject({ mode: z.literal("join-team"), teamCode }),
]);

export const unifiedRegistrationSchema = participantSchema.safeExtend({
  competitions: z.array(z.enum(eventSlugs)).min(1, "Select at least one competition.").max(eventSlugs.length),
  rollNumberInput: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("generated"), studentNumber }),
    z.strictObject({ mode: z.literal("manual"), rollNumber: manualRollNumber }),
  ]),
  agentic: agenticDetailsSchema.optional(),
}).strict().superRefine(({ competitions, agentic, rollNumberInput, branch, college }, ctx) => {
  if (new Set(competitions).size !== competitions.length) {
    ctx.addIssue({ code: "custom", path: ["competitions"], message: "Select each competition only once." });
  }
  if (competitions.includes("agentic-ai") !== Boolean(agentic)) {
    ctx.addIssue({ code: "custom", path: ["agentic"], message: "Select Create a Team or Join a Team when entering Agentic AI." });
  }
  if ((rollNumberPrefix(branch, college) !== null) !== (rollNumberInput.mode === "generated")) {
    ctx.addIssue({ code: "custom", path: ["rollNumberInput"], message: "Use the roll number input for your selected college and branch." });
  }
}).transform(({ competitions, agentic, rollNumberInput, ...details }) => {
  const rollNumber = rollNumberInput.mode === "generated"
    ? generateRollNumber(rollNumberPrefix(details.branch, details.college)!, rollNumberInput.studentNumber, details.batch)
    : rollNumberInput.rollNumber;
  return { competitions, agentic, participant: { ...details, rollNumber } };
});

export type UnifiedRegistration = z.output<typeof unifiedRegistrationSchema>;

export function validateLegacyRollNumber(participant: Participant) {
  const prefix = rollNumberPrefix(participant.branch, participant.college);
  if (prefix === null) return manualRollNumber.safeParse(participant.rollNumber);
  const digits = participant.rollNumber.slice(1, 3);
  return z.literal(generateRollNumber(prefix, digits, participant.batch))
    .refine(() => studentNumber.safeParse(digits).success).safeParse(participant.rollNumber);
}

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

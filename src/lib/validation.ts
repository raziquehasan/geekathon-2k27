import { z } from "zod";
import { isEventDate, isEventTime, isIstDeadlineInput, parseIstDeadline } from "./event-dates";
import { isGitHubUrl, isLinkedInUrl, isPhotoUrl } from "./core-team";
import { events, eventSlugs } from "./events";
import { generateRollNumber, registrationOptions, rollNumberPrefix, semestersByCourse, semestersForCourse } from "./registration-options";

const required = (max: number) => z.string().trim().min(1, "This field is required.").max(max);

export const participantDetailsSchema = z.object({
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
export const manualRollNumberSchema = required(80)
  .transform((value) => value.normalize("NFKC").toUpperCase())
  .pipe(z.string().max(80).regex(/^[\p{L}\p{N}][\p{L}\p{N} ./_-]*[\p{L}\p{N}]$|^[\p{L}\p{N}]$/u,
    "Enter your complete official roll number using letters, digits, spaces, periods, slashes, hyphens, or underscores."));
export const studentNumberSchema = z.string().regex(/^\d{2}$/, "Enter exactly two digits.");
const teamNameKey = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const reservedTeamNames = ["Geekathon", "Geeky MACET", ...eventSlugs.flatMap((slug) => [events[slug].title, events[slug].subtitle])]
  .map(teamNameKey);
export const teamNameSchema = required(60)
  .refine((value) => !/[\p{C}\p{Zl}\p{Zp}]/u.test(value), "Use a team name without control characters.")
  .refine((value) => {
    const key = teamNameKey(value);
    return Boolean(key) && !reservedTeamNames.some((name) => key.includes(name));
  }, "Choose a distinctive team name without official competition or organizer names.");
export const teamCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{5,32}$/, "Enter a valid team code.");

export const participantEditSchema = participantDetailsSchema.extend({ ...academicDetailsSchema.partial().shape, rollNumber: historicalRollNumber });

export type AcademicDetails = z.output<typeof academicDetailsSchema>;
export type Participant = z.output<typeof participantSchema> & { rollNumber: string };
export type ParticipantEdit = z.output<typeof participantEditSchema>;

const legacyParticipantSchema = participantSchema.safeExtend({ rollNumber: historicalRollNumber });
export const individualSchema = legacyParticipantSchema.safeExtend({
  event: z.enum(["dsa-challenge", "english-speaking"]),
});

export const createTeamSchema = legacyParticipantSchema.safeExtend({ teamName: teamNameSchema });
export const joinTeamSchema = legacyParticipantSchema.safeExtend({ teamCode: teamCodeSchema });

export const agenticDetailsSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("create-team"), teamName: teamNameSchema }),
  z.strictObject({ mode: z.literal("join-team"), teamCode: teamCodeSchema }),
]);

export const unifiedRegistrationSchema = participantSchema.safeExtend({
  competitions: z.array(z.enum(eventSlugs)).min(1, "Select at least one competition.").max(eventSlugs.length),
  rollNumberInput: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("generated"), studentNumber: studentNumberSchema }),
    z.strictObject({ mode: z.literal("manual"), rollNumber: manualRollNumberSchema }),
  ]),
  agentic: agenticDetailsSchema.optional(),
}).strict().superRefine(({ competitions, agentic, rollNumberInput, branch, college }, ctx) => {
  if (new Set(competitions).size !== competitions.length) {
    ctx.addIssue({ code: "custom", path: ["competitions"], message: "Select each competition only once." });
  }
  if (competitions.includes("agentic-ai") !== Boolean(agentic)) {
    ctx.addIssue({ code: "custom", path: ["agentic"], message: `Select Create a Team or Join a Team when entering ${events["agentic-ai"].title}` });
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
  if (prefix === null) return manualRollNumberSchema.safeParse(participant.rollNumber);
  const digits = participant.rollNumber.slice(1, 3);
  return z.literal(generateRollNumber(prefix, digits, participant.batch))
    .refine(() => studentNumberSchema.safeParse(digits).success).safeParse(participant.rollNumber);
}

const competitionSettingsSchema = z.object({
  registrationOpen: z.boolean(),
  dates: z.string().trim().max(100),
  timing: z.string().trim().max(160),
  date: z.string().refine((value) => value === "" || isEventDate(value), "Enter a valid competition date."),
  startTime: z.string().refine((value) => value === "" || isEventTime(value), "Enter a valid start time."),
  endTime: z.string().refine((value) => value === "" || isEventTime(value), "Enter a valid end time."),
  venue: required(160),
  rules: z.string().trim().max(6000),
  duration: z.string().trim().max(160),
  judgingCriteria: z.string().trim().max(6000),
  prizes: z.string().trim().max(3000),
});

const showcaseSettingsSchema = z.object({
  themes: z.array(required(120)).min(1).max(30),
  themesConfirmed: z.boolean(),
  criteria: z.array(z.object({ name: required(120), weight: z.number().int().min(1).max(100) })).min(1).max(20),
  criteriaConfirmed: z.boolean(),
  prizeDescriptions: z.array(z.string().trim().max(500)).length(4),
}).superRefine((showcase, ctx) => {
  if (showcase.criteria.reduce((total, { weight }) => total + weight, 0) !== 100) {
    ctx.addIssue({ code: "custom", path: ["criteria"], message: "Judging weights must total 100%." });
  }
  const unique = (labels: string[]) => new Set(labels.map((label) => label.toLowerCase())).size === labels.length;
  if (!unique(showcase.themes)) ctx.addIssue({ code: "custom", path: ["themes"], message: "Use distinct project theme names." });
  if (!unique(showcase.criteria.map(({ name }) => name))) {
    ctx.addIssue({ code: "custom", path: ["criteria"], message: "Use distinct judging criterion names." });
  }
});

const officialDate = z.string().refine(isEventDate, "Enter a valid official event date.");
const registrationDeadline = z.string().refine((value) => {
  if (!value) return true;
  const [date, time] = value.split("T");
  return value.length === 16 && isEventDate(date) && isEventTime(time ?? "");
}, "Enter a valid registration deadline in IST.");
const deadlineInput = z.string().trim().refine(
  (value) => value === "" || isIstDeadlineInput(value),
  "Enter a valid deadline in IST (YYYY-MM-DDTHH:mm).",
);

export const siteSettingsSchema = z.object({
  eventDates: z.tuple([officialDate, officialDate]),
  venue: required(160),
  schedule: z.string().trim().max(8000),
  schedulePublished: z.boolean(),
  registrationDeadline,
  deadlines: z.object({
    registration: deadlineInput,
    editing: deadlineInput,
    departure: deadlineInput,
    joining: deadlineInput,
  }).optional(),
  showcase: showcaseSettingsSchema,
  events: z.record(z.enum(eventSlugs), competitionSettingsSchema),
}).superRefine(({ eventDates, deadlines, events }, ctx) => {
  if (eventDates[0] >= eventDates[1]) {
    ctx.addIssue({ code: "custom", path: ["eventDates"], message: "The second event date must be after the first." });
  }
  for (const slug of eventSlugs) {
    const { date, startTime, endTime } = events[slug];
    if ((date || startTime || endTime) && !eventDates.includes(date)) {
      ctx.addIssue({ code: "custom", path: ["events", slug, "date"], message: "Assign the competition to an official event date before setting times." });
    }
    if (startTime && endTime && startTime >= endTime) {
      ctx.addIssue({ code: "custom", path: ["events", slug, "endTime"], message: "Competition end time must be after its start time." });
    }
  }
  if (deadlines) {
    const parsed = {
      departure: deadlines.departure ? parseIstDeadline(deadlines.departure) : null,
      editing: deadlines.editing ? parseIstDeadline(deadlines.editing) : null,
      joining: deadlines.joining ? parseIstDeadline(deadlines.joining) : null,
    };
    for (const [key, value] of Object.entries(parsed)) {
      if (value === null && deadlines[key as keyof typeof parsed]) {
        ctx.addIssue({ code: "custom", path: ["deadlines", key], message: "Enter a valid deadline in IST." });
      }
    }
    if (parsed.departure !== null && parsed.editing !== null && parsed.departure > parsed.editing) {
      ctx.addIssue({ code: "custom", path: ["deadlines", "editing"], message: "The editing deadline cannot be before the team departure deadline." });
    }
    if (parsed.departure !== null && parsed.joining !== null && parsed.departure > parsed.joining) {
      ctx.addIssue({ code: "custom", path: ["deadlines", "joining"], message: "The joining deadline cannot be before the team departure deadline." });
    }
  }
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

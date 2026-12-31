import { z } from "zod";
import { eventSlugs } from "./events";
import { changeCategories } from "./management-types";
import { agenticDetailsSchema, manualRollNumberSchema, participantDetailsSchema, studentNumberSchema, teamNameSchema } from "./validation";

const events = z.array(z.enum(eventSlugs)).max(eventSlugs.length)
  .refine((values) => new Set(values).size === values.length, "Select each competition only once.");
const personId = z.string().regex(/^[a-f\d]{24}$/i, "Select a student record from the search results.");
const historicalAcademicField = z.string().trim().max(120);

export const managementProfileSchema = participantDetailsSchema.extend({
  course: historicalAcademicField,
  branch: historicalAcademicField,
  batch: historicalAcademicField,
  semester: historicalAcademicField,
  rollNumberInput: z.discriminatedUnion("mode", [
    z.strictObject({ mode: z.literal("keep") }),
    z.strictObject({ mode: z.literal("manual"), rollNumber: manualRollNumberSchema }),
    z.strictObject({ mode: z.literal("generated"), studentNumber: studentNumberSchema }),
  ]),
}).strict();

export const managementActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("profile"), profile: managementProfileSchema }),
  z.strictObject({
    kind: z.literal("participation"), events, confirmWithdrawal: z.boolean().optional(),
    expectedWithdrawals: events.optional(), team: agenticDetailsSchema.optional(),
  }),
  z.strictObject({ kind: z.literal("rename-team"), teamName: teamNameSchema }),
  z.strictObject({ kind: z.literal("transfer-leadership"), memberId: personId }),
  z.strictObject({ kind: z.literal("remove-member"), memberId: personId, confirm: z.literal(true) }),
  z.strictObject({ kind: z.literal("add-member"), memberId: personId, consentConfirmed: z.literal(true) }),
]);

export const managementRequestSchema = z.strictObject({
  registrationId: z.string().trim().min(1).max(64).regex(/^[a-z\d_-]+$/i, "Enter the registration ID shown on your confirmation."),
  category: z.enum(changeCategories),
  message: z.string().trim().min(8).max(1000),
  requestedEvents: events.optional(),
}).refine(({ category, requestedEvents }) => category === "participation" || requestedEvents === undefined, {
  path: ["requestedEvents"], message: "Select competitions only for participation requests.",
});

export const requestDecisionSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("declined"), verified: z.boolean().optional() }),
  z.strictObject({ decision: z.literal("applied"), verified: z.literal(true), action: managementActionSchema.optional() }),
]);

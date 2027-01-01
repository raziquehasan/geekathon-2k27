import { createHash } from "node:crypto";
import type { z } from "zod";
import Registration from "@/models/Registration";
import RegistrationAudit from "@/models/RegistrationAudit";
import RegistrationChangeRequest from "@/models/RegistrationChangeRequest";
import ManagementRateWindow from "@/models/ManagementRateWindow";
import { adminEmail } from "./auth";
import { ApiError, hasMongoCode } from "./http";
import type { ChangeRequestRow } from "./management-types";
import type { managementRequestSchema, requestDecisionSchema } from "./management-validation";
import connectDB from "./mongodb";
import { toPublicEvent } from "./registration-data";
import { applyManagementAction, managementTransaction, requireStudentEditing } from "./student-management";

const windowMs = 10 * 60_000;
type RequestInput = z.output<typeof managementRequestSchema>;
type Decision = z.output<typeof requestDecisionSchema>;

function references(registrationId: string) {
  return [...new Set([registrationId, registrationId.toUpperCase(), registrationId.toLowerCase()])];
}

async function countRequest(key: string, limit: number, bucket: number) {
  const id = `${key}:${bucket}`;
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(bucket + 2 * windowMs) } };
  const window = await ManagementRateWindow.findOneAndUpdate({ _id: id }, update, { upsert: true, new: true })
    .catch((error: unknown) => {
      if (!hasMongoCode(error, 11000)) throw error;
      return ManagementRateWindow.findByIdAndUpdate(id, { $inc: { count: 1 } }, { new: true });
    });
  if (!window || window.count > limit) throw new ApiError(429, "Too many requests. Please try again in a few minutes.");
}

export async function submitManagementRequest(input: RequestInput, request: Request) {
  if (input.category !== "review") await requireStudentEditing();
  await connectDB();
  const address = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim().slice(0, 64) || "local";
  const bucket = Math.floor(Date.now() / windowMs) * windowMs;
  const ipKey = createHash("sha256").update(address).digest("hex");
  await countRequest(ipKey, 12, bucket);
  await countRequest("all", 180, bucket);
  if (input.category !== "review") await requireStudentEditing();
  // Store the request independently of whether the reference exists. The public
  // response never reveals an enrollment, profile, or team.
  await RegistrationChangeRequest.create(input);
}

export async function getManagementRequests(status: string | null, pageValue: string | null): Promise<ChangeRequestRow[]> {
  const page = Number(pageValue ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100_000 || (status && status !== "pending" && status !== "resolved")) {
    throw new ApiError(400, "Choose a valid request page and status.");
  }
  await connectDB();
  const filter = status === "pending" ? { status: "pending" as const }
    : status === "resolved" ? { status: { $in: ["applied" as const, "declined" as const] } } : {};
  const rows = await RegistrationChangeRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip(page * 50).limit(50).lean();
  const linked = await Registration.find({ registrationId: { $in: rows.flatMap((row) => references(row.registrationId)) } })
    .select("student registrationId").lean();
  const students = new Map(linked.map((row) => [row.registrationId, String(row.student)]));
  return rows.map((row) => ({
    id: String(row._id), registrationId: row.registrationId, category: row.category,
    message: row.message, requestedEvents: row.requestedEvents, recruitmentAction: row.recruitmentAction,
    createdAt: row.createdAt.toISOString(), status: row.status,
    studentId: references(row.registrationId).map((reference) => students.get(reference)).find(Boolean) ?? null,
  }));
}

export async function resolveManagementRequest(id: string, decision: Decision) {
  await managementTransaction(async (session) => {
    const pending = await RegistrationChangeRequest.findById(id).session(session);
    if (!pending) throw new ApiError(404, "Change request not found.");
    if (pending.status !== "pending") throw new ApiError(409, "This request has already been resolved.");
    const linked = await Registration.find({ registrationId: { $in: references(pending.registrationId) } })
      .select("student registrationId").session(session).lean();
    const registration = references(pending.registrationId)
      .map((reference) => linked.find((entry) => entry.registrationId === reference)).find(Boolean);
    if (decision.decision === "applied") {
      if (!registration) throw new ApiError(409, "The reference does not match an existing registration.");
      const { action } = decision;
      if (pending.category === "review") {
        if (action) throw new ApiError(400, "A records review cannot apply changes.");
      } else {
        if (!action) throw new ApiError(400, "Choose the verified change to apply.");
        if (pending.category === "profile" && action.kind !== "profile" ||
            pending.category === "participation" && action.kind !== "participation" ||
            pending.category === "team" && action.kind === "profile" ||
            pending.category === "recruitment" && action.kind !== "set-recruitment") {
          throw new ApiError(400, "The selected change does not match this request.");
        }
        if (pending.category === "recruitment" && action.kind === "set-recruitment") {
          const requested = pending.recruitmentAction === "pause" ? "paused" : "open";
          if (action.status !== requested) {
            throw new ApiError(409, "Apply the recruitment action the team leader requested.");
          }
        }
        if (action.kind === "participation") {
          if (pending.requestedEvents && (pending.requestedEvents.length !== action.events.length ||
              !pending.requestedEvents.every((event) => action.events.includes(event)))) {
            throw new ApiError(409, "Apply the requested competitions or ask the student to submit a corrected request.");
          }
          if (pending.category === "team") {
            const other = await Registration.find({ student: registration.student, event: { $ne: "agentic-ai" }, status: { $ne: "cancelled" } })
              .select("event").session(session).lean();
            const selected = action.events.filter((event) => event !== "agentic-ai");
            if (other.length !== selected.length || !other.every((row) => selected.includes(toPublicEvent(row.event) as typeof selected[number]))) {
              throw new ApiError(400, "Use a participation request to change the student's other competitions.");
            }
          }
        }
        const actionEmergency = action && "emergency" in action ? action.emergency : undefined;
        await applyManagementAction(registration.student, action, {
          request: pending._id, emergency: decision.emergency ?? actionEmergency,
        }, session);
      }
    }
    pending.status = decision.decision;
    pending.resolvedAt = new Date();
    pending.resolvedBy = adminEmail() ?? "admin";
    await pending.save({ session });
    if (registration) {
      await RegistrationAudit.create([{
        student: registration.student, actor: pending.resolvedBy, request: pending._id,
        action: decision.decision === "applied" ? "Verified registration request completed" : "Registration request declined",
      }], { session });
    }
  });
}

import mongoose, { Schema, type Model } from "mongoose";
import { eventSlugs, type EventSlug } from "@/lib/events";
import { changeCategories, type ChangeCategory, type RecruitmentAction } from "@/lib/management-types";

interface ChangeRequest {
  registrationId: string;
  category: ChangeCategory;
  message: string;
  requestedEvents?: EventSlug[];
  recruitmentAction?: RecruitmentAction;
  status: "pending" | "applied" | "declined";
  createdAt: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
}

const schema = new Schema<ChangeRequest>({
  registrationId: { type: String, required: true, maxlength: 64 },
  category: { type: String, enum: changeCategories, required: true },
  message: { type: String, required: true, maxlength: 1000 },
  requestedEvents: { type: [String], enum: eventSlugs, default: undefined },
  recruitmentAction: { type: String, enum: ["open", "pause", "resume"] },
  status: { type: String, enum: ["pending", "applied", "declined"], default: "pending", required: true },
  resolvedAt: Date,
  resolvedBy: String,
}, { timestamps: true });
schema.index({ status: 1, createdAt: -1 });

const RegistrationChangeRequest: Model<ChangeRequest> = (mongoose.models.RegistrationChangeRequest as Model<ChangeRequest> | undefined)
  ?? mongoose.model("RegistrationChangeRequest", schema);
export default RegistrationChangeRequest;

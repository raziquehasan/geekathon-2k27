import mongoose, { Schema, type Model, type Types } from "mongoose";
import { eventSlugs, type EventSlug } from "@/lib/events";

interface AuditRecord {
  student: Types.ObjectId;
  actor: string;
  action: string;
  fields?: string[];
  events?: EventSlug[];
  team?: Types.ObjectId;
  request?: Types.ObjectId;
  application?: Types.ObjectId;
  reason?: string;
  createdAt: Date;
}

const schema = new Schema<AuditRecord>({
  student: { type: Schema.Types.ObjectId, required: true, ref: "Student" },
  actor: { type: String, required: true },
  action: { type: String, required: true },
  fields: { type: [String], default: undefined },
  events: { type: [String], enum: eventSlugs, default: undefined },
  team: { type: Schema.Types.ObjectId, ref: "Team" },
  request: { type: Schema.Types.ObjectId, ref: "RegistrationChangeRequest" },
  application: { type: Schema.Types.ObjectId, ref: "TeamApplication" },
  reason: { type: String, maxlength: 500 },
  createdAt: { type: Date, default: Date.now, required: true },
});
schema.index({ student: 1, createdAt: -1 });

const RegistrationAudit: Model<AuditRecord> = (mongoose.models.RegistrationAudit as Model<AuditRecord> | undefined)
  ?? mongoose.model("RegistrationAudit", schema);
export default RegistrationAudit;

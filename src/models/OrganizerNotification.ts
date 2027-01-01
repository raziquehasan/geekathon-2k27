import mongoose, { Schema, type Model, type Types } from "mongoose";

export const notificationKinds = [
  "member_removed",
  "application_accepted",
  "application_rejected",
  "team_joined",
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

interface OrganizerNotification {
  kind: NotificationKind;
  student: Types.ObjectId;
  team?: Types.ObjectId;
  application?: Types.ObjectId;
  note?: string;
  status: "pending" | "completed";
  completedBy?: string;
  completedAt?: Date;
  createdAt: Date;
}

const schema = new Schema<OrganizerNotification>({
  kind: { type: String, enum: notificationKinds, required: true },
  student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
  team: { type: Schema.Types.ObjectId, ref: "Team" },
  application: { type: Schema.Types.ObjectId, ref: "TeamApplication" },
  note: { type: String, maxlength: 300 },
  status: { type: String, enum: ["pending", "completed"], default: "pending", required: true },
  completedBy: String,
  completedAt: Date,
  createdAt: { type: Date, default: Date.now, required: true },
});
schema.index({ status: 1, createdAt: -1 });

const OrganizerNotification: Model<OrganizerNotification> = (mongoose.models.OrganizerNotification as Model<OrganizerNotification> | undefined)
  ?? mongoose.model("OrganizerNotification", schema);
export default OrganizerNotification;

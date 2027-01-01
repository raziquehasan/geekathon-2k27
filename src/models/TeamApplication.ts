import mongoose, { Schema, type Model, type Types } from "mongoose";

export const applicationStatuses = [
  "pending_verification",
  "pending_decision",
  "accepted",
  "rejected",
  "withdrawn",
  "expired",
  "closed",
] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

interface TeamApplication {
  registrationId: string;
  student?: Types.ObjectId;
  team: Types.ObjectId;
  message?: string;
  status: ApplicationStatus;
  closedReason?: string;
  verifiedBy?: string;
  verifiedAt?: Date;
  decidedBy?: string;
  decidedAt?: Date;
  leaderDecision?: "accepted" | "rejected";
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<TeamApplication>({
  registrationId: { type: String, required: true, maxlength: 64 },
  student: { type: Schema.Types.ObjectId, ref: "Student" },
  team: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  message: { type: String, maxlength: 1000 },
  status: { type: String, enum: applicationStatuses, default: "pending_verification", required: true },
  closedReason: { type: String, maxlength: 200 },
  verifiedBy: String,
  verifiedAt: Date,
  decidedBy: String,
  decidedAt: Date,
  leaderDecision: { type: String, enum: ["accepted", "rejected"] },
}, { timestamps: true });

schema.index({ status: 1, createdAt: -1 });
// At most one live application per student per team; this partial index also
// serves student+team lookups, so no separate plain index is declared.
schema.index(
  { student: 1, team: 1 },
  {
    unique: true,
    partialFilterExpression: {
      student: { $exists: true },
      status: { $in: ["pending_verification", "pending_decision"] },
    },
  },
);

const TeamApplication: Model<TeamApplication> = (mongoose.models.TeamApplication as Model<TeamApplication> | undefined)
  ?? mongoose.model("TeamApplication", schema);
export default TeamApplication;

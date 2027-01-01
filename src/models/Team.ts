import mongoose, { Schema, type Model, type Types } from "mongoose";
import { agenticTeamCapacity } from "@/lib/events";

interface Team {
  teamName: string;
  teamCode: string;
  leader: Types.ObjectId;
  members: Types.ObjectId[];
  formerMembers?: Types.ObjectId[];
  problemStatement: Types.ObjectId | null;
  status: "active" | "cancelled";
  recruitmentStatus: "closed" | "open" | "paused";
  recruitmentUpdatedAt?: Date;
  recruitmentUpdatedBy?: string;
  createdAt: Date;
}

const TeamSchema = new Schema<Team>(
  {
    teamName: { type: String, required: true, trim: true, maxlength: 60 },
    teamCode: { type: String, required: true, unique: true, uppercase: true },
    leader: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    members: {
      type: [{ type: Schema.Types.ObjectId, ref: "Student" }],
      validate: {
        validator: (members: Types.ObjectId[]) => members.length >= 1 && members.length <= agenticTeamCapacity,
        message: "Teams must have between 1 and 6 members.",
      },
    },
    formerMembers: { type: [{ type: Schema.Types.ObjectId, ref: "Student" }], default: undefined },
    problemStatement: { type: Schema.Types.ObjectId, ref: "ProblemStatement", default: null },
    status: { type: String, enum: ["active", "cancelled"], default: "active" },
    recruitmentStatus: { type: String, enum: ["closed", "open", "paused"], default: "closed" },
    recruitmentUpdatedAt: Date,
    recruitmentUpdatedBy: String,
  },
  { timestamps: true },
);

TeamSchema.index({ members: 1 }, { unique: true });

const Team: Model<Team> = (mongoose.models.Team as Model<Team> | undefined) ??
  mongoose.model("Team", TeamSchema);

export default Team;

import mongoose, { Schema, type Model, type Types } from "mongoose";
import { legacyCombinedBranch, registrationOptions, semestersByCourse } from "@/lib/registration-options";
import type { AcademicDetails } from "@/lib/validation";

export type StoredEvent = "agentic-ai" | "dsa" | "english-speaking";
export type StoredAcademicDetails = Omit<AcademicDetails, "branch"> & {
  branch: AcademicDetails["branch"] | typeof legacyCombinedBranch;
};

interface Registration {
  student: Types.ObjectId;
  event: StoredEvent;
  registrationId: string;
  rollNumber?: string;
  status: "registered" | "cancelled" | "awaiting_team";
  team: Types.ObjectId | null;
  academics?: Partial<StoredAcademicDetails>;
  createdAt: Date;
  updatedAt: Date;
}

const RegistrationSchema = new Schema<Registration>(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    event: { type: String, enum: ["dsa", "english-speaking", "agentic-ai"], required: true },
    registrationId: { type: String, required: true, unique: true },
    rollNumber: { type: String, trim: true },
    status: { type: String, enum: ["registered", "cancelled", "awaiting_team"], default: "registered" },
    team: { type: Schema.Types.ObjectId, ref: "Team", default: null },
    academics: {
      course: { type: String, enum: [...registrationOptions.course] },
      branch: { type: String, enum: [...registrationOptions.branch, legacyCombinedBranch] },
      batch: { type: String, enum: [...registrationOptions.batch] },
      semester: { type: String, enum: [...semestersByCourse["B.Tech"]] },
    },
  },
  { timestamps: true },
);

RegistrationSchema.index({ student: 1, event: 1 }, { unique: true });
RegistrationSchema.index({ createdAt: -1 });

const Registration: Model<Registration> = (mongoose.models.Registration as Model<Registration> | undefined) ??
  mongoose.model("Registration", RegistrationSchema);

export default Registration;

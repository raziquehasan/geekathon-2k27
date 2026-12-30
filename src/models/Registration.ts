import mongoose, { Schema, type Model, type Types } from "mongoose";

export type StoredEvent = "agentic-ai" | "dsa" | "english-speaking";

interface Registration {
  student: Types.ObjectId;
  event: StoredEvent;
  registrationId: string;
  status: "registered" | "cancelled";
  team: Types.ObjectId | null;
  createdAt: Date;
}

const RegistrationSchema = new Schema<Registration>(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    event: { type: String, enum: ["dsa", "english-speaking", "agentic-ai"], required: true },
    registrationId: { type: String, required: true, unique: true },
    status: { type: String, enum: ["registered", "cancelled"], default: "registered" },
    team: { type: Schema.Types.ObjectId, ref: "Team", default: null },
  },
  { timestamps: true },
);

RegistrationSchema.index({ student: 1, event: 1 }, { unique: true });
RegistrationSchema.index({ createdAt: -1 });

const Registration: Model<Registration> = (mongoose.models.Registration as Model<Registration> | undefined) ??
  mongoose.model("Registration", RegistrationSchema);

export default Registration;

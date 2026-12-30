import mongoose, { Schema, type Model } from "mongoose";
import { isGitHubUrl, isLinkedInUrl, isPhotoUrl } from "@/lib/core-team";

interface CoreTeamMember {
  fullName: string;
  batch: string;
  role: string;
  photoUrl: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  displayOrder: number;
  isVisible: boolean;
  seedKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const urlValidation = (validator: (value: string) => boolean, message: string) => ({
  validator: (value: string | null | undefined) => !value || validator(value),
  message,
});

const CoreTeamMemberSchema = new Schema<CoreTeamMember>({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  batch: { type: String, required: true, trim: true, maxlength: 40 },
  role: { type: String, required: true, trim: true, maxlength: 120 },
  photoUrl: {
    type: String,
    default: null,
    trim: true,
    maxlength: 2048,
    validate: urlValidation(isPhotoUrl, "Enter a valid profile photo URL."),
  },
  linkedinUrl: {
    type: String,
    default: null,
    trim: true,
    maxlength: 2048,
    validate: urlValidation(isLinkedInUrl, "Enter a valid LinkedIn profile URL."),
  },
  githubUrl: {
    type: String,
    default: null,
    trim: true,
    maxlength: 2048,
    validate: urlValidation(isGitHubUrl, "Enter a valid GitHub profile URL."),
  },
  displayOrder: { type: Number, default: 0, min: 0 },
  isVisible: { type: Boolean, default: true },
  seedKey: { type: String, trim: true, maxlength: 80, unique: true, sparse: true },
}, { timestamps: true });

CoreTeamMemberSchema.index({ isVisible: 1, displayOrder: 1, createdAt: 1 });

const CoreTeamMember: Model<CoreTeamMember> = (mongoose.models.CoreTeamMember as Model<CoreTeamMember> | undefined) ??
  mongoose.model("CoreTeamMember", CoreTeamMemberSchema);

export default CoreTeamMember;

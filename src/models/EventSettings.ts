import mongoose, { Schema, type Model } from "mongoose";
import { type CompetitionSettings, type SiteSettings } from "@/lib/events";

type SettingsDocument = SiteSettings & { _id: string };

const CompetitionSchema = new Schema<CompetitionSettings>({
  registrationOpen: Boolean,
  dates: String,
  timing: String,
  venue: String,
  rules: String,
  duration: String,
  judgingCriteria: String,
  prizes: String,
}, { _id: false });

const EventSettingsSchema = new Schema<SettingsDocument>({
  _id: String,
  dates: String,
  datesConfirmed: Boolean,
  schedule: String,
  events: {
    "agentic-ai": CompetitionSchema,
    "dsa-challenge": CompetitionSchema,
    "english-speaking": CompetitionSchema,
  },
}, { timestamps: true });

const EventSettings: Model<SettingsDocument> = (mongoose.models.EventSettings as Model<SettingsDocument> | undefined) ??
  mongoose.model("EventSettings", EventSettingsSchema);

export default EventSettings;

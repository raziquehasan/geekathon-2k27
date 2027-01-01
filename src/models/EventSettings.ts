import mongoose, { Schema, type Model } from "mongoose";
import { type CompetitionSettings, type DeadlineSettings, type ShowcaseSettings, type SiteSettings } from "@/lib/events";

type SettingsDocument = Omit<SiteSettings, "eventDates" | "deadlines"> & {
  _id: string;
  eventDates?: string[];
  deadlines?: Partial<DeadlineSettings>;
};

const CompetitionSchema = new Schema<CompetitionSettings>({
  registrationOpen: Boolean,
  dates: String,
  timing: String,
  date: String,
  startTime: String,
  endTime: String,
  venue: String,
  rules: String,
  duration: String,
  judgingCriteria: String,
  prizes: String,
}, { _id: false });

const CriterionSchema = new Schema<ShowcaseSettings["criteria"][number]>({
  name: String,
  weight: Number,
}, { _id: false });

const DeadlineSchema = new Schema<DeadlineSettings>({
  registration: String,
  editing: String,
  departure: String,
  joining: String,
}, { _id: false });

const ShowcaseSchema = new Schema<ShowcaseSettings>({
  themes: { type: [String], default: undefined },
  themesConfirmed: Boolean,
  criteria: { type: [CriterionSchema], default: undefined },
  criteriaConfirmed: Boolean,
  prizeDescriptions: { type: [String], default: undefined },
}, { _id: false });

const EventSettingsSchema = new Schema<SettingsDocument>({
  _id: String,
  dates: String,
  datesConfirmed: Boolean,
  eventDates: { type: [String], default: undefined },
  venue: String,
  schedule: String,
  schedulePublished: Boolean,
  registrationDeadline: String,
  deadlines: DeadlineSchema,
  showcase: ShowcaseSchema,
  events: {
    "agentic-ai": CompetitionSchema,
    "dsa-challenge": CompetitionSchema,
    "english-speaking": CompetitionSchema,
  },
}, { timestamps: true });

const EventSettings: Model<SettingsDocument> = (mongoose.models.EventSettings as Model<SettingsDocument> | undefined) ??
  mongoose.model("EventSettings", EventSettingsSchema);

export default EventSettings;

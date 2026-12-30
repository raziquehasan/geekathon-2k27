import mongoose, { Schema, type Model } from "mongoose";

interface Announcement {
  title: string;
  body: string;
  published: boolean;
}

const AnnouncementSchema = new Schema<Announcement>({
  title: { type: String, required: true },
  body: { type: String, required: true },
  published: { type: Boolean, default: false },
}, { timestamps: true });

const Announcement: Model<Announcement> = (mongoose.models.Announcement as Model<Announcement> | undefined) ??
  mongoose.model("Announcement", AnnouncementSchema);

export default Announcement;

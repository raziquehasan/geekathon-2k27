import mongoose, { Schema, type Model } from "mongoose";

interface RateWindow {
  _id: string;
  count: number;
  expiresAt: Date;
}

const schema = new Schema<RateWindow>({
  _id: String,
  count: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ManagementRateWindow: Model<RateWindow> = (mongoose.models.ManagementRateWindow as Model<RateWindow> | undefined)
  ?? mongoose.model("ManagementRateWindow", schema);
export default ManagementRateWindow;

import mongoose, { Schema, type Model } from "mongoose";

interface SettingsAuditEntry {
  actor: string;
  action: string;
  changes: { field: string; previous: string; next: string }[];
  createdAt: Date;
}

const schema = new Schema<SettingsAuditEntry>({
  actor: { type: String, required: true },
  action: { type: String, required: true },
  changes: {
    type: [{
      _id: false,
      field: { type: String, required: true },
      previous: { type: String, required: true },
      next: { type: String, required: true },
    }],
    default: [],
  },
  createdAt: { type: Date, default: Date.now, required: true },
});
schema.index({ createdAt: -1 });

const SettingsAudit: Model<SettingsAuditEntry> = (mongoose.models.SettingsAudit as Model<SettingsAuditEntry> | undefined)
  ?? mongoose.model("SettingsAudit", schema);
export default SettingsAudit;

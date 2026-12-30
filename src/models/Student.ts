import mongoose, { Schema, type Model } from "mongoose";
import { registrationOptions } from "@/lib/registration-options";

interface Student {
  fullName: string;
  rollNumber: string;
  email: string;
  phone: string;
  college?: string;
  collegeKey?: string;
  course?: (typeof registrationOptions.course)[number];
  rollNumberKey?: string;
  branch: string;
  semesterOrYear?: string;
  batch?: string;
  semester?: number;
}

const StudentSchema = new Schema<Student>(
  {
    fullName: { type: String, required: true, trim: true },
    rollNumber: { type: String, required: true, trim: true, uppercase: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    phone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
    college: { type: String, trim: true },
    collegeKey: String,
    course: { type: String, enum: registrationOptions.course },
    rollNumberKey: String,
    branch: { type: String, required: true, trim: true },
    semesterOrYear: { type: String, trim: true },
    batch: { type: String, trim: true },
    semester: { type: Number, min: 1, max: 8 },
  },
  { timestamps: true },
);

StudentSchema.index(
  { collegeKey: 1, course: 1, rollNumberKey: 1 },
  { unique: true, partialFilterExpression: { rollNumberKey: { $type: "string" } } },
);

const Student: Model<Student> = (mongoose.models.Student as Model<Student> | undefined) ??
  mongoose.model("Student", StudentSchema);

export default Student;

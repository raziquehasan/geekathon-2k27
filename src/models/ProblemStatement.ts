import mongoose, { Schema, type Model } from "mongoose";

interface ProblemStatement {
  title: string;
  description: string;
  category: string;
  requirements: string;
  expectedOutcome: string;
  published: boolean;
}

const ProblemStatementSchema = new Schema<ProblemStatement>({
  title: { type: String, required: true },
  description: { type: String, required: true },
  category: { type: String, required: true },
  requirements: { type: String, default: "" },
  expectedOutcome: { type: String, default: "" },
  published: { type: Boolean, default: false },
}, { timestamps: true });

const ProblemStatement: Model<ProblemStatement> = (mongoose.models.ProblemStatement as Model<ProblemStatement> | undefined) ??
  mongoose.model("ProblemStatement", ProblemStatementSchema);

export default ProblemStatement;

import mongoose from "mongoose";

try {
  process.loadEnvFile(".env.local");
} catch {
  // The environment may already provide MONGODB_URI.
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is missing. Add it to .env.local or provide it in the environment.");
  process.exit(1);
}

const seedKey = "initial-core-team-2k27-v1";
const members = [
  { seedKey: "razique-hasan", fullName: "Razique Hasan", batch: "2023", role: "Core Team Member" },
  { seedKey: "md-yaseen-khan", fullName: "Md. Yaseen Khan", batch: "2025", role: "Core Team Member" },
  { seedKey: "md-arif-raza", fullName: "Md Arif Raza", batch: "2025", role: "Core Team Member" },
  { seedKey: "seraj-muner-faridy", fullName: "Seraj Muner Faridy", batch: "2025", role: "Core Team Member" },
  { seedKey: "afreen-naaz", fullName: "Afreen Naaz", batch: "2026", role: "Core Team Member" },
];

const memberSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  batch: { type: String, required: true, trim: true, maxlength: 40 },
  role: { type: String, required: true, trim: true, maxlength: 120 },
  photoUrl: { type: String, default: null, trim: true, maxlength: 2048 },
  linkedinUrl: { type: String, default: null, trim: true, maxlength: 2048 },
  githubUrl: { type: String, default: null, trim: true, maxlength: 2048 },
  displayOrder: { type: Number, default: 0, min: 0 },
  isVisible: { type: Boolean, default: true },
  seedKey: { type: String, trim: true, maxlength: 80, unique: true, sparse: true },
}, { timestamps: true });

const stateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
}, { timestamps: true });

const CoreTeamMember = mongoose.models.CoreTeamMember ?? mongoose.model("CoreTeamMember", memberSchema);
const CoreTeamSeedState = mongoose.models.CoreTeamSeedState ?? mongoose.model("CoreTeamSeedState", stateSchema);

async function main() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  if (await CoreTeamSeedState.exists({ key: seedKey })) {
    console.log("Initial core team already seeded; no changes made.");
    return;
  }

  let inserted = 0;
  let alreadyPresent = 0;
  for (const [index, member] of members.entries()) {
    const result = await CoreTeamMember.updateOne(
      { seedKey: member.seedKey },
      { $setOnInsert: { ...member, displayOrder: index + 1, isVisible: true } },
      { upsert: true },
    );
    if (result.upsertedCount) inserted += 1;
    else alreadyPresent += 1;
  }

  await CoreTeamSeedState.create({ key: seedKey });
  console.log(`Core team seed complete: ${inserted} inserted, ${alreadyPresent} already present.`);
}

main()
  .catch((error) => {
    console.error("Core team seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });

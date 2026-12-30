import { institution } from "./events";

export const registrationOptions = {
  course: ["B.Tech", "Diploma"],
  branch: [
    "Computer Science and Engineering (CSE Core)",
    "Artificial Intelligence (AI)",
    "Data Science (DS)",
    "Civil Engineering",
    "Mechanical Engineering",
    "Electrical Engineering",
  ],
  batch: ["2023", "2024", "2025", "2026"],
} as const;

const rollNumberPrefixes = {
  "Computer Science and Engineering (CSE Core)": "0",
  "Artificial Intelligence (AI)": "5",
  "Data Science (DS)": "6",
  "Civil Engineering": null,
  "Mechanical Engineering": "2",
  "Electrical Engineering": null,
} satisfies Record<(typeof registrationOptions.branch)[number], string | null>;

export function normalizeCollege(college: string) {
  const key = college.normalize("NFKC").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const macet = institution.toLowerCase().replace(" & ", " and ");
  const withoutLocation = key.replace(/(?: patna)?(?: bihar)?(?: india)?$/, "");
  return withoutLocation.replaceAll(" ", "") === "macet" || withoutLocation === macet ? "macet" : key || college.trim().toLowerCase();
}

export function rollNumberPrefix(branch: string, college: string) {
  if (college.trim() && normalizeCollege(college) !== "macet") return null;
  if (!Object.hasOwn(rollNumberPrefixes, branch)) return null;
  return rollNumberPrefixes[branch as keyof typeof rollNumberPrefixes];
}

export function generateRollNumber(prefix: string, studentNumber: string, batch: string) {
  return `${prefix}${studentNumber}/${batch.slice(-2)}`;
}

export function rollNumberIdentity(rollNumber: string) {
  return rollNumber.normalize("NFKC").toUpperCase().replace(/[\s./_-]/g, "");
}

export const legacyCombinedBranch = "Artificial Intelligence and Data Science (AI & DS)";

const diplomaSemesters = ["1", "2", "3", "4", "5", "6"] as const;

export const semestersByCourse = {
  "B.Tech": [...diplomaSemesters, "7", "8"],
  Diploma: diplomaSemesters,
} as const satisfies Record<(typeof registrationOptions.course)[number], readonly string[]>;

export function semestersForCourse(course?: string | null): readonly string[] {
  return course === "B.Tech" || course === "Diploma" ? semestersByCourse[course] : [];
}

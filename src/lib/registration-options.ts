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

export const legacyCombinedBranch = "Artificial Intelligence and Data Science (AI & DS)";

const diplomaSemesters = ["1", "2", "3", "4", "5", "6"] as const;

export const semestersByCourse = {
  "B.Tech": [...diplomaSemesters, "7", "8"],
  Diploma: diplomaSemesters,
} as const satisfies Record<(typeof registrationOptions.course)[number], readonly string[]>;

export function semestersForCourse(course?: string | null): readonly string[] {
  return course === "B.Tech" || course === "Diploma" ? semestersByCourse[course] : [];
}

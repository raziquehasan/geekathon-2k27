import type { EventSlug } from "./events";

export const changeCategories = ["profile", "participation", "team", "review"] as const;
export type ChangeCategory = (typeof changeCategories)[number];

export const studentEditingCutoff = Date.parse("2027-01-06T00:00:00+05:30");
export const studentEditingDeadlineLabel = "5 January 2027, 11:59 PM IST";

export function managementClock(serverNow = Date.now()) {
  return { serverNow, editingCutoff: studentEditingCutoff, editingOpen: serverNow < studentEditingCutoff };
}

export interface StudentSearchResult {
  id: string;
  fullName: string;
  rollNumber: string;
  email: string;
  phone: string;
}

export interface ChangeRequestRow {
  id: string;
  registrationId: string;
  category: ChangeCategory;
  message: string;
  requestedEvents?: EventSlug[];
  createdAt: string;
  status: "pending" | "applied" | "declined";
  studentId: string | null;
}

export interface ManagementProfile extends StudentSearchResult {
  college: string;
  course: string;
  branch: string;
  batch: string;
  semester: string;
}

export interface ManagementView extends ReturnType<typeof managementClock> {
  profile: ManagementProfile;
  participation: { event: EventSlug; status: "registered" | "cancelled"; registrationId: string; createdAt: string }[];
  openEvents: EventSlug[];
  team: null | {
    name: string;
    code: string;
    members: { id: string; name: string; isLeader: boolean; isSelf: boolean }[];
  };
  history: { id: string; action: string; fields?: string[]; events?: EventSlug[]; createdAt: string }[];
}

export type RollNumberEdit = { mode: "keep" } | { mode: "manual"; rollNumber: string } | { mode: "generated"; studentNumber: string };
export type ProfileEdit = Omit<ManagementProfile, "id" | "rollNumber"> & { rollNumberInput: RollNumberEdit };
export type TeamChoice = { mode: "create-team"; teamName: string } | { mode: "join-team"; teamCode: string };

export type ManagementAction =
  | { kind: "profile"; profile: ProfileEdit }
  | { kind: "participation"; events: EventSlug[]; confirmWithdrawal?: boolean; expectedWithdrawals?: EventSlug[]; team?: TeamChoice }
  | { kind: "rename-team"; teamName: string }
  | { kind: "transfer-leadership"; memberId: string }
  | { kind: "remove-member"; memberId: string; confirm: true }
  | { kind: "add-member"; memberId: string; consentConfirmed: true };

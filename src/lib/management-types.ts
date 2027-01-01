import type { EventSlug } from "./events";

export const changeCategories = ["profile", "participation", "team", "recruitment", "review"] as const;
export type ChangeCategory = (typeof changeCategories)[number];
export type RecruitmentAction = "open" | "pause" | "resume";

export const studentEditingCutoff = Date.parse("2027-01-06T00:00:00+05:30");
export const studentEditingDeadlineLabel = "5 January 2027, 11:59 PM IST";

export interface DeadlineCutoffs {
  registration: number;
  editing: number;
  departure: number;
  joining: number;
}

export interface ManagementClock {
  serverNow: number;
  registrationCutoff: number;
  editingCutoff: number;
  departureCutoff: number;
  joiningCutoff: number;
  registrationOpen: boolean;
  editingOpen: boolean;
  departureOpen: boolean;
  joiningOpen: boolean;
}

export function managementClock(serverNow = Date.now(), cutoffs?: DeadlineCutoffs): ManagementClock {
  const editing = cutoffs?.editing ?? studentEditingCutoff;
  const registration = cutoffs?.registration ?? editing;
  const departure = cutoffs?.departure ?? Date.parse("2027-01-05T00:00:00+05:30");
  const joining = cutoffs?.joining ?? editing;
  return {
    serverNow,
    registrationCutoff: registration,
    editingCutoff: editing,
    departureCutoff: departure,
    joiningCutoff: joining,
    registrationOpen: serverNow < registration,
    editingOpen: serverNow < editing,
    departureOpen: serverNow < departure,
    joiningOpen: serverNow < joining,
  };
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
  recruitmentAction?: RecruitmentAction;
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
  participation: { event: EventSlug; status: "registered" | "cancelled" | "awaiting_team"; registrationId: string; createdAt: string }[];
  openEvents: EventSlug[];
  team: null | {
    name: string;
    code: string;
    recruitmentStatus: "closed" | "open" | "paused";
    members: { id: string; name: string; isLeader: boolean; isSelf: boolean }[];
  };
  history: { id: string; action: string; fields?: string[]; events?: EventSlug[]; createdAt: string }[];
}

export type RollNumberEdit = { mode: "keep" } | { mode: "manual"; rollNumber: string } | { mode: "generated"; studentNumber: string };
export type ProfileEdit = Omit<ManagementProfile, "id" | "rollNumber"> & { rollNumberInput: RollNumberEdit };
export type TeamChoice = { mode: "create-team"; teamName: string } | { mode: "join-team"; teamCode: string };

export type EmergencyOverride = { reason: string };

export type ManagementAction = (
  | { kind: "profile"; profile: ProfileEdit }
  | { kind: "participation"; events: EventSlug[]; confirmWithdrawal?: boolean; expectedWithdrawals?: EventSlug[]; team?: TeamChoice }
  | { kind: "rename-team"; teamName: string }
  | { kind: "transfer-leadership"; memberId: string }
  | { kind: "remove-member"; memberId: string; confirm: true }
  | { kind: "add-member"; memberId: string; consentConfirmed: true }
  | { kind: "set-recruitment"; status: "open" | "paused" | "closed" }
) & { emergency?: EmergencyOverride };

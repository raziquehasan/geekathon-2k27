export interface CoreTeamMember {
  _id: string;
  fullName: string;
  batch: string;
  role: string;
  photoUrl: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  displayOrder: number;
  isVisible: boolean;
  createdAt: string;
  updatedAt: string;
}

export const initialCoreTeamMembers = [
  { seedKey: "razique-hasan", fullName: "Razique Hasan", batch: "2023", role: "Core Team Member" },
  { seedKey: "md-yaseen-khan", fullName: "Md. Yaseen Khan", batch: "2025", role: "Core Team Member" },
  { seedKey: "md-arif-raza", fullName: "Md Arif Raza", batch: "2025", role: "Core Team Member" },
  { seedKey: "seraj-muner-faridy", fullName: "Seraj Muner Faridy", batch: "2025", role: "Core Team Member" },
  { seedKey: "afreen-naaz", fullName: "Afreen Naaz", batch: "2026", role: "Core Team Member" },
] as const;

function parseUrl(value: string, protocol: "http" | "https" | "http-or-https" = "http-or-https") {
  try {
    const url = new URL(value.trim());
    const allowed = protocol === "http-or-https"
      ? url.protocol === "http:" || url.protocol === "https:"
      : url.protocol === `${protocol}:`;
    return allowed ? url : null;
  } catch {
    return null;
  }
}

export function isHttpUrl(value: string) {
  return parseUrl(value) !== null;
}

export function isPhotoUrl(value: string) {
  const trimmed = value.trim();
  if (isHttpUrl(trimmed)) return true;
  return trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("..") && trimmed.length <= 2048;
}

function hasProfilePath(url: URL) {
  return url.pathname.replace(/\/+$/, "").length > 1;
}

export function isLinkedInUrl(value: string) {
  const url = parseUrl(value, "https");
  if (!url || !hasProfilePath(url)) return false;
  return url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com");
}

export function isGitHubUrl(value: string) {
  const url = parseUrl(value, "https");
  if (!url || !hasProfilePath(url)) return false;
  return url.hostname === "github.com" || url.hostname.endsWith(".github.com");
}

export function memberInitials(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const initials = parts.slice(0, 2)
    .map((part) => part.replace(/[^\p{L}\p{N}]/gu, "").charAt(0))
    .join("");
  return (initials || fullName.trim().slice(0, 2) || "?").toUpperCase();
}

type MemberRecord = {
  _id?: unknown;
  fullName?: string | null;
  batch?: string | null;
  role?: string | null;
  photoUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  displayOrder?: number | null;
  isVisible?: boolean | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

function isoDate(value: Date | string | null | undefined) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  return typeof value === "string" && value ? value : "";
}

function optionalUrl(value: string | null | undefined, validator: (url: string) => boolean) {
  const trimmed = value?.trim() ?? "";
  return trimmed && validator(trimmed) ? trimmed : null;
}

export function serializeCoreTeamMember(member: MemberRecord): CoreTeamMember {
  return {
    _id: member._id == null ? "" : String(member._id),
    fullName: member.fullName?.trim() ?? "",
    batch: member.batch?.trim() ?? "",
    role: member.role?.trim() ?? "",
    photoUrl: optionalUrl(member.photoUrl, isPhotoUrl),
    linkedinUrl: optionalUrl(member.linkedinUrl, isLinkedInUrl),
    githubUrl: optionalUrl(member.githubUrl, isGitHubUrl),
    displayOrder: Number.isFinite(member.displayOrder) ? Number(member.displayOrder) : 0,
    isVisible: member.isVisible !== false,
    createdAt: isoDate(member.createdAt),
    updatedAt: isoDate(member.updatedAt),
  };
}

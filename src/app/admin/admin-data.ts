"use client";

import { useEffect, useState } from "react";
import type { EventSlug } from "@/lib/events";

export interface Participant {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
  college: string;
  course: string | null;
  branch: string;
  batch: string | null;
  semester: string | null;
  semesterOrYear: string;
  rollNumber: string;
}

export interface Registration {
  _id: string;
  registrationId: string;
  event: EventSlug | "dsa";
  status: string;
  createdAt: string;
  student: Participant | null;
  team: { _id: string; teamName: string; teamCode: string } | null;
}

export interface Team {
  _id: string;
  teamName: string;
  teamCode: string;
  leader: Participant | null;
  members: Participant[];
  createdAt: string;
  status: string;
}

export interface Stats {
  uniqueParticipants: number;
  totalRegistrations: number;
  withdrawnRegistrations: number;
  totalTeams: number;
  cancelledTeams: number;
  agenticParticipants: number;
  dsaRegistrations: number;
  englishRegistrations: number;
  recent: Registration[];
  awaitingTeam: number;
  recruitingTeams: number;
  pausedRecruitmentTeams: number;
  fullTeams: number;
  pendingApplications: number;
}

export interface ContentItem {
  _id: string;
  title: string;
  published: boolean;
  description?: string;
  category?: string;
  requirements?: string;
  expectedOutcome?: string;
  body?: string;
}

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : dateFormat.format(date);
}

export function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : "The request could not be completed.";
}

export async function adminRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, {
    ...options,
    cache: "no-store",
    headers: options?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (response.status === 401 && path !== "login") {
    window.location.replace("/admin");
    throw new Error("Your session has expired. Please sign in again.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.message || "The request could not be completed. Try again.");
  }
  return result.data as T;
}

export function useAdminData<T>(path: string) {
  const [revision, setRevision] = useState(0);
  const key = `${path}:${revision}`;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    adminRequest<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setResult({ key, error: errorMessage(reason) });
      });
    return () => controller.abort();
  }, [key, path]);

  const current = result?.key === key ? result : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: current === null,
    refresh: () => setRevision((value) => value + 1),
  };
}

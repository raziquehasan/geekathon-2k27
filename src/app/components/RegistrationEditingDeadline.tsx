"use client";

import { useEffect, useState } from "react";
import { parseIstDeadline, istDeadlineLabel } from "@/lib/event-dates";
import { defaultDeadlines, type DeadlineSettings } from "@/lib/events";
import { studentEditingDeadlineLabel } from "@/lib/management-types";

function labelFor(value: string | undefined) {
  const parsed = parseIstDeadline(value);
  return parsed === null ? studentEditingDeadlineLabel : istDeadlineLabel(parsed);
}

export function RegistrationEditingDeadline() {
  const [label, setLabel] = useState(studentEditingDeadlineLabel);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/public/settings", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        const deadlines = result?.data?.deadlines as DeadlineSettings | undefined;
        if (response.ok && deadlines) setLabel(labelFor(deadlines.editing || defaultDeadlines.editing));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return <time>{label}</time>;
}

import { studentEditingCutoff, studentEditingDeadlineLabel } from "@/lib/management-types";

export function RegistrationEditingDeadline() {
  const lastMinute = new Date(studentEditingCutoff - 60_000).toISOString();
  return <time dateTime={lastMinute}>{studentEditingDeadlineLabel}</time>;
}

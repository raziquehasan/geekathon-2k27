import Link from "next/link";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { CountdownClock } from "./CountdownClock";
import styles from "../(public)/home.module.css";

// Official deadline input is a local date/time in Asia/Kolkata (UTC+05:30).
function parseDeadline(target?: string) {
  if (!target || !/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(target)) return null;
  const localTime = target.length === 16 ? target + ":00" : target;
  const timestamp = Date.parse(localTime + "+05:30");
  if (!Number.isFinite(timestamp)) return null;

  const expected = new Date(timestamp + (5 * 60 + 30) * 60 * 1000).toISOString().slice(0, 19);
  return expected === localTime ? timestamp : null;
}

export function RegistrationCountdown({
  officialDeadline,
  schedulePublished,
}: {
  officialDeadline?: string;
  schedulePublished?: boolean;
}) {
  const deadline = parseDeadline(officialDeadline);
  if (deadline !== null) {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(deadline);
    return (
      <>
        <p className={styles.clockDeadline}>
          Registration deadline <time dateTime={new Date(deadline).toISOString()}>{formatted} IST</time>
        </p>
        <CountdownClock key={deadline} deadline={deadline} />
      </>
    );
  }

  return (
    <Link href="/schedule" className={styles.scheduleNotice}>
      <CalendarClock size={18} aria-hidden="true" />
      <span>{schedulePublished ? "View the official schedule" : "Official schedule to be announced"}</span>
      <ArrowUpRight size={14} aria-hidden="true" />
    </Link>
  );
}

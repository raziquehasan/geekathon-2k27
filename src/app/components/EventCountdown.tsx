"use client";

import { Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { eventCountdownState, type EventDates } from "@/lib/event-dates";
import styles from "../(public)/home.module.css";

const labels = ["Days", "Hours", "Minutes", "Seconds"];

export function EventCountdown({ dates }: { dates: EventDates }) {
  const [now, setNow] = useState<number | null>(null);
  const [firstDate, secondDate] = dates;

  useEffect(() => {
    function update() {
      const currentTime = Date.now();
      setNow(currentTime);
      if (eventCountdownState([firstDate, secondDate], currentTime).phase === "concluded") {
        window.clearInterval(interval);
      }
    }

    const interval = window.setInterval(update, 1000);
    update();
    return () => window.clearInterval(interval);
  }, [firstDate, secondDate]);

  const state = now === null ? null : eventCountdownState(dates, now);
  const phase = state?.phase ?? "upcoming";
  const seconds = state?.remainingSeconds ?? null;
  const values = seconds === null ? null : [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
  const timerLabel = phase === "upcoming" ? "Countdown to the first event date" : "Countdown to the second event date";

  return (
    <div className={styles.launchCountdown}>
      <p className={styles.launchLabel}><Clock3 size={16} aria-hidden="true" />Event countdown <span>IST</span></p>
      <div className={styles.launchClockPanel}>
        {phase === "second-day" || phase === "concluded" ? (
          <p className={styles.launchClockMessage} role="status">
            {phase === "second-day" ? "It’s the second event day!" : "The event dates have concluded."}
          </p>
        ) : (
          <>
            <p className={styles.launchClockMessage} role="status">
              {phase === "first-day" && <strong>It’s the first event day! </strong>}{timerLabel}
            </p>
            <div className={styles.countdown} role="timer" aria-label={timerLabel}>
              {labels.map((label, index) => (
                <div className={styles.countdownUnit} key={label}>
                  <span><strong>{values ? String(values[index]).padStart(2, "0") : "–"}</strong></span>
                  <small>{label}</small>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import styles from "../(public)/home.module.css";

export function CountdownClock({ deadline }: { deadline: number }) {
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    let timeout = window.setTimeout(update, 0);

    function update() {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining) {
        const nextSecond = (deadline - Date.now()) % 1000;
        timeout = window.setTimeout(update, Math.max(30, nextSecond || 1000));
      }
    }

    return () => window.clearTimeout(timeout);
  }, [deadline]);

  if (seconds === 0) {
    return <p className={styles.clockFinished} role="status">The registration deadline has passed.</p>;
  }

  const values = seconds === null
    ? [null, null, null, null]
    : [
        Math.floor(seconds / 86400),
        Math.floor(seconds / 3600) % 24,
        Math.floor(seconds / 60) % 60,
        seconds % 60,
      ];

  return (
    <div className={styles.countdown} role="timer" aria-label="Time until the registration deadline">
      {["Days", "Hours", "Minutes", "Seconds"].map((label, index) => {
        const value = values[index] === null ? "–" : String(values[index]).padStart(2, "0");
        return (
          <div className={styles.countdownUnit} key={label}>
            <span><strong key={value}>{value}</strong></span>
            <small>{label}</small>
          </div>
        );
      })}
    </div>
  );
}

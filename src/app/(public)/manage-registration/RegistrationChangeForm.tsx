"use client";

import Link from "next/link";
import { ArrowRight, CalendarClock, CircleCheck, ClipboardList, LoaderCircle, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RegistrationEditingDeadline } from "@/app/components/RegistrationEditingDeadline";
import { events, eventSlugs, type EventSlug } from "@/lib/events";
import type { ChangeCategory, managementClock } from "@/lib/management-types";
import styles from "./manage-registration.module.css";

const categories = {
  profile: {
    label: "Update student details",
    hint: "List the fields you want to update, such as your name, phone number, course, or roll number. Confirm the corrected values with the organizers.",
  },
  participation: {
    label: "Change competition participation",
    hint: "Tell the organizers which competitions you want to add, withdraw from, or rejoin.",
  },
  team: {
    label: "Change my Skill Issue? team",
    hint: "Explain the team change you want, such as joining, leaving, renaming a team, or transferring leadership.",
  },
  recruitment: {
    label: "Manage team recruitment",
    hint: "Tell the organizers whether you lead a Skill Issue? team and whether you want to open, pause, or resume recruitment for it.",
  },
  review: {
    label: "Review my registration or team",
    hint: "Tell the organizers what you want to check about your registrations or current team.",
  },
} satisfies Record<ChangeCategory, { label: string; hint: string }>;

type Clock = { status: "loading" | "unavailable" } | { status: "ready"; seconds: number };
type ServerClock = ReturnType<typeof managementClock>;

const countdownUnits = [
  { label: "Days", seconds: 86_400 },
  { label: "Hours", seconds: 3_600, cycle: 24 },
  { label: "Minutes", seconds: 60, cycle: 60 },
  { label: "Seconds", seconds: 1, cycle: 60 },
];

function useEditingClock() {
  const [clock, setClock] = useState<Clock>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let interval: ReturnType<typeof setInterval> | undefined;

    async function loadClock() {
      try {
        const response = await fetch("/api/manage-registration", { cache: "no-store", signal: controller.signal });
        const result = await response.json() as { success: boolean; data?: ServerClock };
        if (
          !response.ok || !result.success || !result.data ||
          !Number.isFinite(result.data.serverNow) || !Number.isFinite(result.data.editingCutoff)
        ) {
          throw new Error("Editing status unavailable");
        }
        if (controller.signal.aborted) return;

        const { serverNow, editingCutoff, editingOpen } = result.data;
        const anchor = performance.now();
        const remaining = editingOpen ? editingCutoff - serverNow : 0;

        function update() {
          const seconds = Math.max(0, Math.ceil((remaining - (performance.now() - anchor)) / 1_000));
          setClock({ status: "ready", seconds });
          if (seconds === 0) clearInterval(interval);
        }

        if (remaining > 0) interval = setInterval(update, 1_000);
        update();
      } catch {
        if (!controller.signal.aborted) setClock({ status: "unavailable" });
      }
    }

    void loadClock();
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [attempt]);

  function refreshClock() {
    setClock({ status: "loading" });
    setAttempt((previous) => previous + 1);
  }

  return { clock, refreshClock };
}

function EditingDeadline({ clock, onRetry }: { clock: Clock; onRetry: () => void }) {
  return (
    <section className={styles.deadline} aria-labelledby="editing-deadline-title">
      <h2 id="editing-deadline-title"><CalendarClock size={19} aria-hidden="true" /> Editing deadline</h2>
      <p><RegistrationEditingDeadline /></p>
      {clock.status === "ready" && (
        clock.seconds > 0 ? (
          <dl className={styles.countdown} role="timer" aria-label="Time remaining to make registration changes">
            {countdownUnits.map(({ label, seconds, cycle }) => {
              const value = Math.floor(clock.seconds / seconds);
              return (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{String(cycle ? value % cycle : value).padStart(2, "0")}</dd>
                </div>
              );
            })}
          </dl>
        ) : <p className={styles.deadlineClosed} role="status">The editing deadline has passed. You can still ask the organizers to review your registration.</p>
      )}
      {clock.status === "loading" && <p className={styles.clockNote} role="status">Checking editing status…</p>}
      {clock.status === "unavailable" && (
        <div className={styles.clockRetry}>
          <p className={styles.clockNote} role="status">The current editing status is unavailable.</p>
          <button className="text-link" type="button" onClick={onRetry}>Check again</button>
        </div>
      )}
    </section>
  );
}

export function RegistrationChangeForm() {
  const { clock, refreshClock } = useEditingClock();
  const [category, setCategory] = useState<ChangeCategory | "">("");
  const [withdrawAll, setWithdrawAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const editingOpen = clock.status === "ready" && clock.seconds > 0;
  const changesPaused = Boolean(category && category !== "review" && !editingOpen);

  useEffect(() => {
    if (submitted) confirmationHeading.current?.focus();
  }, [submitted]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category || submitting || changesPaused) return;

    const fields = new FormData(event.currentTarget);
    const selectedEvents = fields.getAll("requestedEvents") as EventSlug[];
    const requestedEvents = withdrawAll ? [] : selectedEvents.length ? selectedEvents : undefined;
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/manage-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: String(fields.get("registrationId")).trim(),
          category,
          message: String(fields.get("message")).trim(),
          ...(category === "participation" && requestedEvents !== undefined && { requestedEvents }),
          ...(category === "recruitment" && { recruitmentAction: String(fields.get("recruitmentAction")) }),
        }),
      });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) {
        setError(result.message || "The request could not be submitted. Please try again.");
        if (category !== "review" && (response.status === 403 || response.status === 409)) refreshClock();
        return;
      }
      setSubmitted(true);
    } catch {
      setError("The request service could not be reached. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={`shell-width page-gutter ${styles.layout}`}>
      <EditingDeadline clock={clock} onRetry={refreshClock} />

      {submitted ? (
        <section className={`registration-panel ${styles.formPanel} ${styles.confirmation}`} aria-labelledby="request-received-title">
          <CircleCheck size={35} aria-hidden="true" />
          <h2 id="request-received-title" ref={confirmationHeading} tabIndex={-1}>Request received</h2>
          <p>Meet the organizers with your college ID and registration reference so they can review your request.</p>
          <Link className="button button-quiet" href="/">Return to Geekathon</Link>
        </section>
      ) : (
        <section className={`registration-panel ${styles.formPanel}`} aria-labelledby="request-title">
          <h2 id="request-title"><ClipboardList size={21} aria-hidden="true" /> Submit a request</h2>
          <form onSubmit={submit} aria-busy={submitting}>
            <fieldset className={styles.requestFields} disabled={submitting}>
              <legend className="sr-only">Registration request</legend>
              <div className="form-field">
                <label htmlFor="request-registration-id">Registration ID</label>
                <input id="request-registration-id" name="registrationId" required maxLength={64} autoComplete="off"
                  pattern={"[A-Za-z0-9_\\-]+"} autoCapitalize="characters" spellCheck={false}
                  aria-describedby="request-reference-hint" />
                <p className="field-hint" id="request-reference-hint">Use a registration ID from your confirmation screen.</p>
              </div>

              <div className="form-field">
                <label htmlFor="request-category">Request type</label>
                <select id="request-category" name="category" required value={category}
                  onChange={(event) => {
                    setCategory(event.target.value as ChangeCategory | "");
                    setWithdrawAll(false);
                    setError("");
                  }}>
                  <option value="" disabled>Choose a request type</option>
                  {Object.entries(categories).map(([key, { label }]) => (
                    <option key={key} value={key} disabled={key !== "review" && !editingOpen}>{label}</option>
                  ))}
                </select>
              </div>

              {category === "recruitment" && (
                <div className="form-field">
                  <label htmlFor="request-recruitment-action">Recruitment change</label>
                  <select id="request-recruitment-action" name="recruitmentAction" required>
                    <option value="open">Open recruitment for my team</option>
                    <option value="pause">Pause recruitment for my team</option>
                    <option value="resume">Resume recruitment for my team</option>
                  </select>
                  <p className="field-hint">Only the current team leader’s request can be applied. The organizers verify your identity and leadership first.</p>
                </div>
              )}

              {category === "participation" && (
                <fieldset className={styles.competitions} aria-describedby="requested-events-hint">
                  <legend>Desired competitions <span>(optional)</span></legend>
                  <p id="requested-events-hint" className="field-hint">Select every competition you want to take part in after the change.</p>
                  {eventSlugs.map((slug) => (
                    <label key={slug} className={styles.checkOption}>
                      <input type="checkbox" value={slug} name="requestedEvents" disabled={withdrawAll || changesPaused} />
                      <span>{events[slug].title}</span>
                    </label>
                  ))}
                  <label className={styles.checkOption}>
                    <input type="checkbox" checked={withdrawAll} disabled={changesPaused}
                      onChange={(event) => setWithdrawAll(event.target.checked)} />
                    <span>I want to withdraw from all competitions.</span>
                  </label>
                </fieldset>
              )}

              <div className="form-field">
                <label htmlFor="request-message">What would you like the organizers to review?</label>
                <textarea id="request-message" name="message" required minLength={8} maxLength={1000} rows={4}
                  aria-describedby={category ? "request-message-hint" : undefined} />
                {category && <p className="field-hint" id="request-message-hint">{categories[category].hint}</p>}
              </div>
            </fieldset>
            {changesPaused && <p className="form-error" role="status">You can submit a registration review while editing is closed.</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button" type="submit" disabled={submitting || !category || changesPaused}>
              {submitting ? <><LoaderCircle className="spinner" size={17} aria-hidden="true" /> Submitting…</>
                : <>{withdrawAll ? "Send withdrawal request" : "Submit request"} <ArrowRight size={17} aria-hidden="true" /></>}
            </button>
          </form>
        </section>
      )}
      <aside className={styles.verification} aria-labelledby="verification-title">
        <h2 id="verification-title"><ShieldCheck size={19} aria-hidden="true" /> Organizer review</h2>
        <p>Take your college ID and registration reference to the Geeky MACET organizers. They’ll verify your identity before sharing registration details or approving a change.</p>
        <p>Missing your registration ID? <Link className="text-link" href="/#contact">Contact the organizers</Link> for help.</p>
      </aside>
    </div>
  );
}

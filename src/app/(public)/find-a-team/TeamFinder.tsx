"use client";

import { Search, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { agenticTeamCapacity, events } from "@/lib/events";
import styles from "./find-a-team.module.css";

interface RecruitingTeam {
  id: string;
  teamName: string;
  leaderName: string;
  leaderRollMasked: string;
  memberCount: number;
  slotsAvailable: number;
  recruitmentStatus: "open" | "paused" | "closed";
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; teams: RecruitingTeam[] };

const showcaseTitle = events["agentic-ai"].title;

function ApplyDialog({ team, onClose, onSubmitted }: {
  team: RecruitingTeam;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/public/team-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: String(form.get("registrationId") ?? ""),
          teamId: team.id,
          message: String(form.get("message") ?? "") || undefined,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.success !== true) {
        throw new Error(result?.message || "The application could not be submitted. Try again.");
      }
      setDone(true);
      onSubmitted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The application could not be submitted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className={styles.dialog}
      ref={dialog}
      aria-labelledby="apply-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    >
      <div className={styles.dialogHeader}>
        <h2 id="apply-title">Apply to {team.teamName}</h2>
        <button type="button" className={styles.iconButton} aria-label="Close application form" onClick={onClose} disabled={busy}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      {done ? (
        <div className={styles.dialogBody}>
          <p role="status">
            Thank you. Your application has been recorded. The Geekathon organizers will verify your
            registration and contact you with the next steps. You can apply to other teams while you wait.
          </p>
          <div className={styles.dialogActions}>
            <button type="button" className="button" onClick={onClose}>Done</button>
          </div>
        </div>
      ) : (
        <form className={styles.dialogBody} onSubmit={submit}>
          <p className={styles.dialogNote}>
            Enter the registration ID shown on your {showcaseTitle} confirmation. The organizers verify
            every application in person before the team leader reviews it — no account or password needed.
          </p>
          <label className={styles.field}>
            <span>Registration ID</span>
            <input name="registrationId" required minLength={4} maxLength={64} autoComplete="off"
              placeholder="GK27-…" />
          </label>
          <label className={styles.field}>
            <span>Short note for the team leader (optional)</span>
            <textarea name="message" rows={3} maxLength={1000}
              placeholder="A line about your skills or why you'd like to join." />
          </label>
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className="button button-quiet" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="button" disabled={busy}>
              {busy ? "Submitting…" : "Submit application"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function RecruitingTeams({ onApply }: { onApply: (team: RecruitingTeam) => void }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/public/find-a-team", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok || result?.success !== true) throw new Error(result?.message || "Teams are unavailable right now.");
        return result.data as RecruitingTeam[];
      })
      .then((teams) => { if (!controller.signal.aborted) setState({ status: "ready", teams }); })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", message: reason instanceof Error ? reason.message : "Teams are unavailable right now." });
        }
      });
    return () => controller.abort();
  }, []);

  const teams = state.status === "ready" ? state.teams : [];
  const term = query.trim().toLowerCase();
  const visible = term
    ? teams.filter((team) => team.teamName.toLowerCase().includes(term) || team.leaderName.toLowerCase().includes(term))
    : teams;

  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search recruiting teams</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search team or leader name" maxLength={80} />
        </label>
        {state.status === "ready" && (
          <p className={styles.count} role="status">
            {visible.length} {visible.length === 1 ? "team" : "teams"} recruiting
          </p>
        )}
      </div>

      {state.status === "loading" && (
        <div className={styles.statePanel} role="status"><p>Loading recruiting teams…</p></div>
      )}
      {state.status === "error" && (
        <div className={styles.statePanel} role="alert">
          <p>{state.message}</p>
          <button type="button" className="button button-quiet" onClick={() => window.location.reload()}>Try again</button>
        </div>
      )}
      {state.status === "ready" && !teams.length && (
        <div className={styles.statePanel}>
          <Users size={26} aria-hidden="true" />
          <h2>No teams are recruiting right now</h2>
          <p>
            You can still create your own {showcaseTitle} team during registration — a solo team of one
            is welcome. If you need help finding teammates, contact the Geekathon organizers at the venue
            or through the contact details on the About page.
          </p>
          <a className="button" href="/register">Register for {showcaseTitle}</a>
        </div>
      )}
      {state.status === "ready" && teams.length > 0 && !visible.length && (
        <div className={styles.statePanel}>
          <p>No recruiting teams match “{query}”.</p>
        </div>
      )}

      {visible.length > 0 && (
        <ul className={styles.grid}>
          {visible.map((team) => (
            <li key={team.id} className={styles.card}>
              <div className={styles.cardTop}>
                <h2>{team.teamName}</h2>
                <span className={styles.status} data-status={team.recruitmentStatus}>
                  {team.recruitmentStatus === "open" ? "Recruiting" : team.recruitmentStatus === "paused" ? "Paused" : "Closed"}
                </span>
              </div>
              <dl className={styles.cardFacts}>
                <div><dt>Team leader</dt><dd>{team.leaderName}</dd></div>
                <div><dt>Leader roll number</dt><dd><code>{team.leaderRollMasked}</code></dd></div>
                <div><dt>Members</dt><dd>{team.memberCount} of {agenticTeamCapacity}</dd></div>
                <div><dt>Slots open</dt><dd>{team.slotsAvailable} of {agenticTeamCapacity}</dd></div>
              </dl>
              <div className={styles.slotBar} aria-hidden="true">
                {Array.from({ length: agenticTeamCapacity }, (_, index) => (
                  <span key={index} data-filled={index < team.memberCount} />
                ))}
              </div>
              <button type="button" className="button" onClick={() => onApply(team)}>
                Apply to Join
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function TeamFinder() {
  const [applying, setApplying] = useState<RecruitingTeam | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <section className={"shell-width page-gutter " + styles.section} aria-label="Find a team">
      <RecruitingTeams key={reloadKey} onApply={setApplying} />

      <p className={styles.footnote}>
        Only students with an eligible {showcaseTitle} registration can apply. Applications are verified
        by the organizers before the team leader reviews them. Team codes, contact details and project
        information are never shown here.
      </p>

      {applying && (
        <ApplyDialog
          team={applying}
          onClose={() => setApplying(null)}
          onSubmitted={() => setReloadKey((key) => key + 1)}
        />
      )}
    </section>
  );
}

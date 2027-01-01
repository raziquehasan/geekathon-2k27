"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { events } from "@/lib/events";
import {
  adminRequest, errorMessage, formatTimestamp, useAdminData,
} from "./admin-data";
import { DataState } from "./AdminUi";
import { StudentSearch } from "./StudentEditor";
import type { StudentSearchResult } from "@/lib/management-types";
import styles from "./admin.module.css";
import local from "./studentManagement.module.css";

type Notify = (message: string) => void;

interface RecruitmentTeam {
  id: string;
  teamName: string;
  teamCode: string;
  leaderName: string;
  memberCount: number;
  capacity: number;
  slotsAvailable: number;
  recruitmentStatus: "closed" | "open" | "paused";
  status: string;
  full: boolean;
}

interface RecruitmentData {
  joiningOpen: boolean;
  joiningCutoff: string;
  teams: RecruitmentTeam[];
}

interface ApplicationRow {
  id: string;
  registrationId: string;
  status: string;
  message?: string;
  createdAt: string;
  decidedAt?: string;
  leaderDecision?: "accepted" | "rejected";
  team: { id: string; teamName: string; teamCode: string; status: string } | null;
  student: { id: string; fullName: string; rollNumber: string; email: string; phone: string } | null;
}

interface ApplicationDetail extends Omit<ApplicationRow, "team" | "student"> {
  closedReason?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  decidedBy?: string;
  team: {
    id: string; teamName: string; teamCode: string; status: string;
    recruitmentStatus: string; memberCount: number; capacity: number;
    leaderName: string | null;
    members: { id: string; fullName: string; rollNumber: string }[];
  } | null;
  student: { id: string; fullName: string; rollNumber: string; email: string; phone: string; awaitingTeam: boolean } | null;
}

interface AwaitingRow {
  registrationId: string;
  createdAt: string;
  student: { id: string; fullName: string; rollNumber: string; email: string; phone: string } | null;
}

interface NotificationRow {
  id: string;
  kind: string;
  status: "pending" | "completed";
  note?: string;
  createdAt: string;
  completedAt?: string;
  student: { id: string; fullName: string; rollNumber: string } | null;
  team: { id: string; teamName: string } | null;
}

const applicationStatuses: Record<string, string> = {
  pending_verification: "Pending verification",
  pending_decision: "Awaiting leader decision",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  expired: "Expired",
  closed: "Closed",
};

const notificationLabels: Record<string, string> = {
  member_removed: "Member removed",
  application_accepted: "Application accepted",
  application_rejected: "Application rejected",
  team_joined: "Team joining completed",
};

const recruitmentLabels = { closed: "Closed", open: "Open", paused: "Paused" } as const;

function badge(status: string) {
  return <span className={styles.badge}>{applicationStatuses[status] ?? status}</span>;
}

export function TeamRecruitment({ notify }: { notify: Notify }) {
  const data = useAdminData<RecruitmentData>("team-recruitment");
  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  async function setStatus(team: RecruitmentTeam, status: "open" | "paused" | "closed") {
    const reason = (reasons[team.id] ?? "").trim();
    setBusy(team.id);
    setError("");
    try {
      await adminRequest(`team-recruitment/${team.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(reason && { emergency: { reason } }) }),
      });
      data.refresh();
      notify(`${team.teamName} recruitment set to ${recruitmentLabels[status].toLowerCase()}.`);
    } catch (reason_) {
      setError(errorMessage(reason_));
    } finally {
      setBusy("");
    }
  }

  if (!data.data) return <DataState {...data} />;
  const { teams, joiningOpen, joiningCutoff } = data.data;
  return (
    <section className={styles.panel} aria-label="Team recruitment">
      <div className={styles.panelHeading}>
        <div>
          <h2>Team recruitment</h2>
          <p className={styles.muted}>
            {joiningOpen
              ? `Recruitment and joining are open until ${formatTimestamp(joiningCutoff)} IST.`
              : `The recruitment and joining deadline has passed (${formatTimestamp(joiningCutoff)} IST). Emergency overrides require a reason.`}
          </p>
        </div>
      </div>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {teams.length ? (
        <div className={styles.tableScroll} role="region" aria-label="Team recruitment table" tabIndex={0}>
          <table className={styles.table}>
            <thead><tr>
              <th scope="col">Team</th><th scope="col">Leader</th><th scope="col">Members</th>
              <th scope="col">Slots</th><th scope="col">Recruitment</th><th scope="col">Actions</th>
            </tr></thead>
            <tbody>
              {teams.map((team) => (
                <tr key={team.id}>
                  <td><strong>{team.teamName}</strong><br /><small><code>{team.teamCode}</code></small></td>
                  <td>{team.leaderName}</td>
                  <td>{team.memberCount} / {team.capacity}</td>
                  <td>{team.slotsAvailable}</td>
                  <td>{recruitmentLabels[team.recruitmentStatus]}{team.full && <><br /><small>Team full</small></>}</td>
                  <td>
                    <div className={styles.actions}>
                      {team.recruitmentStatus !== "open" && (
                        <button type="button" className={styles.secondary} disabled={Boolean(busy) || team.full || team.status !== "active"}
                          onClick={() => setStatus(team, "open")}>Open</button>
                      )}
                      {team.recruitmentStatus !== "paused" && (
                        <button type="button" className={styles.secondary} disabled={Boolean(busy)}
                          onClick={() => setStatus(team, "paused")}>Pause</button>
                      )}
                      {team.recruitmentStatus !== "closed" && (
                        <button type="button" className={styles.danger} disabled={Boolean(busy)}
                          onClick={() => setStatus(team, "closed")}>Close</button>
                      )}
                    </div>
                    <label className={styles.field}>
                      <span className={styles.muted}>Emergency reason (after deadline)</span>
                      <input
                        placeholder="Required only for post-deadline overrides"
                        value={reasons[team.id] ?? ""}
                        maxLength={500}
                        onChange={(event) => setReasons((current) => ({ ...current, [team.id]: event.target.value }))}
                        aria-label={`Emergency override reason for ${team.teamName}`}
                      />
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className={styles.empty}>No teams yet.</p>}
    </section>
  );
}

export function TeamApplications({ notify, onManageStudent }: { notify: Notify; onManageStudent: (studentId: string) => void }) {
  const [filter, setFilter] = useState<"pending" | "resolved" | "all">("pending");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const params = new URLSearchParams({ status: filter, ...(query.trim() && { q: query.trim() }) });
  const data = useAdminData<ApplicationRow[]>(`team-applications?${params}`);
  const detail = useAdminData<ApplicationDetail>(selectedId ? `team-applications/${selectedId}` : "team-applications/__none__");
  const rows = data.data ?? [];

  return (
    <div className={styles.stack}>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="applications-title">
        <div className={local.recordSummary}>
          <h2 id="applications-title">Team applications</h2>
          <div className={local.sectionSwitch} role="group" aria-label="Application status">
            {(["pending", "resolved", "all"] as const).map((value) => (
              <button key={value} type="button" className={styles.secondary} aria-pressed={filter === value}
                onClick={() => { setFilter(value); setSelectedId(null); }}>
                {value === "pending" ? "Pending" : value === "resolved" ? "Resolved" : "All"}
              </button>
            ))}
          </div>
        </div>
        <form className={local.searchForm} onSubmit={(event) => { event.preventDefault(); setQuery(String(new FormData(event.currentTarget).get("q") ?? "")); }}>
          <label className={styles.field}>
            <span>Search name, roll number, email, or team</span>
            <input type="search" name="q" maxLength={120} defaultValue={query} />
          </label>
          <button className={styles.secondary} type="submit">Search</button>
          <a className={styles.secondary} href="/api/admin/team-applications/export" download>
            <Download size={16} aria-hidden="true" /> Export CSV
          </a>
        </form>
        {!data.data ? <DataState {...data} /> : rows.length ? (
          <ul className={`${local.recordsList} ${local.requestList}`}>
            {rows.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.student?.fullName ?? row.registrationId}</strong>
                  <small>
                    {row.student ? `${row.student.rollNumber} · ` : ""}{row.team?.teamName ?? "Unknown team"} ·{" "}
                    {formatTimestamp(row.createdAt)} IST
                  </small>
                </div>
                {badge(row.status)}
                <button type="button" className={styles.secondary} data-selected={row.id === selectedId}
                  aria-expanded={row.id === selectedId} onClick={() => setSelectedId(row.id)}>Review</button>
              </li>
            ))}
          </ul>
        ) : <p className={styles.muted}>No applications in this view.</p>}
      </section>
      {selectedId && (
        <ApplicationReview
          key={selectedId}
          detail={detail}
          notify={notify}
          onManageStudent={onManageStudent}
          onClose={() => { setSelectedId(null); data.refresh(); }}
        />
      )}
    </div>
  );
}

function ApplicationReview({ detail, notify, onManageStudent, onClose }: {
  detail: ReturnType<typeof useAdminData<ApplicationDetail>>;
  notify: Notify;
  onManageStudent: (studentId: string) => void;
  onClose: () => void;
}) {
  const [verified, setVerified] = useState(false);
  const [consent, setConsent] = useState(false);
  const [leaderAccepted, setLeaderAccepted] = useState<"accepted" | "rejected" | "">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  if (!detail.data) return <section className={styles.panel}><DataState {...detail} /></section>;
  const application = detail.data;
  const pending = application.status === "pending_verification" || application.status === "pending_decision";

  async function decide(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await adminRequest(`team-applications/${application.id}`, { method: "PATCH", body: JSON.stringify(body) });
      notify("Application updated.");
      detail.refresh();
      onClose();
    } catch (reason_) {
      setError(errorMessage(reason_));
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.settingsPanel} ${local.requestPanel}`} aria-labelledby="application-review-title">
      <div className={local.recordSummary}>
        <h2 id="application-review-title" ref={heading} tabIndex={-1}>Team application</h2>
        <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Close</button>
      </div>
      <div className={local.recordSummary}>
        <p><code>{application.registrationId}</code> · {formatTimestamp(application.createdAt)} IST</p>
        {badge(application.status)}
      </div>
      {application.message && <p className={local.requestMessage}>{application.message}</p>}
      {application.closedReason && <p className={styles.muted}>Closed reason: {application.closedReason}</p>}
      {application.team && (
        <div>
          <strong>{application.team.teamName}</strong>
          <p className={styles.muted}>
            {application.team.memberCount} / {application.team.capacity} members · recruitment {application.team.recruitmentStatus} · leader {application.team.leaderName ?? "unavailable"}
          </p>
          <ul className={local.recordsList} aria-label="Team members">
            {application.team.members.map((member) => (
              <li key={member.id}><div><strong>{member.fullName}</strong><small>{member.rollNumber}</small></div></li>
            ))}
          </ul>
        </div>
      )}
      {application.student ? (
        <div>
          <strong>Applicant</strong>
          <dl className={styles.detailsGrid}>
            <div><dt>Name</dt><dd>{application.student.fullName}</dd></div>
            <div><dt>Roll number</dt><dd><code>{application.student.rollNumber}</code></dd></div>
            <div><dt>Email</dt><dd>{application.student.email}</dd></div>
            <div><dt>Phone</dt><dd>{application.student.phone}</dd></div>
            <div><dt>Registration</dt><dd><code>{application.registrationId}</code></dd></div>
          </dl>
          {application.student.awaitingTeam && <p className={styles.muted}>This student is currently awaiting a team.</p>}
          <button type="button" className={styles.secondary} onClick={() => onManageStudent(application.student!.id)}>
            Open student record
          </button>
        </div>
      ) : <p className={styles.muted}>Applicant identity is not linked yet. Verify the registration before approving.</p>}

      {pending && (
        <div className={styles.stack}>
          <label className={`${styles.checkField} ${styles.openGate}`}>
            <input type="checkbox" checked={verified} disabled={busy} onChange={(event) => setVerified(event.target.checked)} />
            <span>I verified the applicant’s college ID and registration in person.</span>
          </label>
          {application.status === "pending_verification" && (
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={!verified || busy || !application.student}
                onClick={() => decide({ action: "verify", verified: true })}>
                Mark applicant verified
              </button>
            </div>
          )}
          {application.status === "pending_decision" && (
            <>
              <p className={styles.muted}>
                Record the team leader’s decision after their off-platform interview. The leader’s identity and authority must already be verified.
              </p>
              <div className={local.sectionSwitch} role="group" aria-label="Leader decision">
                {(["accepted", "rejected"] as const).map((value) => (
                  <button key={value} type="button" className={styles.secondary} aria-pressed={leaderAccepted === value}
                    onClick={() => setLeaderAccepted(value)}>
                    Leader {value === "accepted" ? "accepted" : "rejected"}
                  </button>
                ))}
              </div>
              <label className={styles.checkField}>
                <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />
                <span>I verified the applicant’s consent to join this team.</span>
              </label>
              <label className={styles.field}>
                <span>Reason or notes (optional)</span>
                <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} disabled={busy} />
              </label>
              <div className={styles.actions}>
                {leaderAccepted === "accepted" && (
                  <button type="button" className={styles.primary} disabled={!verified || !consent || busy || !application.student}
                    onClick={() => decide({
                      action: "approve", verified: true, consentConfirmed: true,
                      leaderDecision: "accepted",
                      ...(reason.trim() && { emergency: { reason: reason.trim() } }),
                    })}>
                    Approve — add to team
                  </button>
                )}
                {leaderAccepted === "rejected" && (
                  <button type="button" className={styles.danger} disabled={!verified || busy}
                    onClick={() => decide({
                      action: "reject", verified: true, leaderDecision: "rejected",
                      ...(reason.trim() && { reason: reason.trim() }),
                    })}>
                    Reject application
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
    </section>
  );
}

export function AwaitingTeam({ onManageStudent }: { onManageStudent: (studentId: string) => void }) {
  const data = useAdminData<AwaitingRow[]>("awaiting-team");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<StudentSearchResult | null>(null);
  const rows = (data.data ?? []).filter((row) => {
    const term = query.trim().toLowerCase();
    if (!term) return true;
    return [row.registrationId, row.student?.fullName, row.student?.rollNumber, row.student?.email]
      .some((value) => value?.toLowerCase().includes(term));
  });

  return (
    <section className={styles.panel} aria-label="Awaiting team students">
      <div className={styles.panelHeading}>
        <div>
          <h2>Awaiting team students</h2>
          <p className={styles.muted}>
            Students who left or were removed from a {events["agentic-ai"].title} team keep their registration and can join or create a team until the joining deadline.
          </p>
        </div>
      </div>
      <form className={local.searchForm} onSubmit={(event) => {
        event.preventDefault();
        setQuery(String(new FormData(event.currentTarget).get("q") ?? ""));
      }}>
        <label className={styles.field}>
          <span>Search awaiting students</span>
          <input type="search" name="q" maxLength={120} />
        </label>
        <button className={styles.secondary} type="submit">Search</button>
      </form>
      {!data.data ? <DataState {...data} /> : rows.length ? (
        <ul className={local.recordsList}>
          {rows.map((row) => (
            <li key={row.registrationId}>
              <div>
                <strong>{row.student?.fullName ?? "Student unavailable"}</strong>
                <small>
                  {row.student ? `${row.student.rollNumber} · ${row.student.email} · ` : ""}
                  <code>{row.registrationId}</code> · {formatTimestamp(row.createdAt)} IST
                </small>
              </div>
              {row.student && (
                <button type="button" className={styles.secondary}
                  onClick={() => onManageStudent(row.student!.id)}>
                  Manage student
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>{query ? "No awaiting-team students match this search." : "No students are awaiting a team."}</p>}
      <details className={styles.stack}>
        <summary>Find any student to place on a team</summary>
        <StudentSearch onSelect={setPicked} />
        {picked && <p className={styles.muted}>Selected {picked.fullName} · {picked.rollNumber}</p>}
        {picked && (
          <button type="button" className={styles.secondary} onClick={() => onManageStudent(picked.id)}>
            Open student record
          </button>
        )}
      </details>
    </section>
  );
}

export function OrganizerNotifications({ notify }: { notify: Notify }) {
  const [filter, setFilter] = useState<"pending" | "completed" | "all">("pending");
  const data = useAdminData<NotificationRow[]>(`notifications?status=${filter === "all" ? "" : filter}`);
  const rows = data.data ?? [];

  async function complete(row: NotificationRow) {
    try {
      await adminRequest(`notifications/${row.id}`, { method: "PATCH" });
      data.refresh();
      notify("Notification marked as completed.");
    } catch (reason) {
      notify(errorMessage(reason));
    }
  }

  return (
    <section className={styles.panel} aria-label="Manual notifications">
      <div className={styles.panelHeading}>
        <div>
          <h2>Manual notifications</h2>
          <p className={styles.muted}>
            No messages are sent automatically. Contact students manually (WhatsApp or in person), then mark each item complete.
            Member removals should be communicated to the student immediately.
          </p>
        </div>
        <div className={local.sectionSwitch} role="group" aria-label="Notification status">
          {(["pending", "completed", "all"] as const).map((value) => (
            <button key={value} type="button" className={styles.secondary} aria-pressed={filter === value}
              onClick={() => setFilter(value)}>
              {value === "all" ? "All" : value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
      </div>
      {!data.data ? <DataState {...data} /> : rows.length ? (
        <ul className={local.recordsList}>
          {rows.map((row) => (
            <li key={row.id}>
              <div>
                <strong>{notificationLabels[row.kind] ?? row.kind}</strong>
                {row.note && <small>{row.note}</small>}
                <small>
                  {row.student ? `${row.student.fullName} · ${row.student.rollNumber}` : "Student unavailable"}
                  {row.team ? ` · ${row.team.teamName}` : ""} · {formatTimestamp(row.createdAt)} IST
                </small>
              </div>
              {row.status === "pending" ? (
                <button type="button" className={styles.secondary} onClick={() => complete(row)}>Mark notified</button>
              ) : (
                <span className={styles.badge}>Completed{row.completedAt ? ` · ${formatTimestamp(row.completedAt)} IST` : ""}</span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>No notifications in this view.</p>}
    </section>
  );
}

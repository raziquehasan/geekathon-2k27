"use client";

import { Copy, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { agenticTeamCapacity, events, eventSlugs, type EventSlug } from "@/lib/events";
import type { ManagementAction, ManagementView, StudentSearchResult } from "@/lib/management-types";
import { generateRollNumber, registrationOptions, rollNumberPrefix, semestersForCourse } from "@/lib/registration-options";
import { teamNameSchema } from "@/lib/validation";
import { errorMessage, formatTimestamp, useAdminData } from "./admin-data";
import { ConfirmDialog, DataState } from "./AdminUi";
import styles from "./admin.module.css";
import local from "./studentManagement.module.css";

export type SaveStudentAction = (action: ManagementAction) => Promise<void>;
type EditorProps = { view: ManagementView; enabled: boolean; busy: boolean; save: SaveStudentAction; reviewing?: boolean };
type ProfileAction = Extract<ManagementAction, { kind: "profile" }>;
type TeamMode = "" | "join-team" | "create-team";

export const participationStatus = (status: string) =>
  status === "cancelled" ? "Withdrawn" : status === "awaiting_team" ? "Awaiting team" : "Active";

function StudentSearchResults({ query, onSelect, omit }: {
  query: string; onSelect: (student: StudentSearchResult) => void; omit: readonly string[];
}) {
  const results = useAdminData<StudentSearchResult[]>(`student-management?${new URLSearchParams({ q: query })}`);
  if (!results.data) return <DataState {...results} />;
  const students = results.data.filter((student) => !omit.includes(student.id));
  if (!students.length) return <p className={styles.muted}>No matching students.</p>;
  return (
    <ul className={local.recordsList} aria-label="Matching students">
      {students.map((student) => (
        <li key={student.id}>
          <div>
            <strong>{student.fullName}</strong>
            <small>{[student.rollNumber, student.email, student.phone].filter(Boolean).join(" · ")}</small>
          </div>
          <button type="button" className={styles.secondary} onClick={() => onSelect(student)} aria-label={`Select ${student.fullName}`}>Select</button>
        </li>
      ))}
    </ul>
  );
}

export function StudentSearch({ onSelect, omit = [] }: {
  onSelect: (student: StudentSearchResult) => void; omit?: readonly string[];
}) {
  const [query, setQuery] = useState("");

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(String(new FormData(event.currentTarget).get("query") ?? "").trim());
  }

  return (
    <div className={styles.stack}>
      <form className={local.searchForm} onSubmit={search}>
        <label className={styles.field}>
          <span>Name, roll number, email, or phone</span>
          <input type="search" name="query" required minLength={2} maxLength={120} />
        </label>
        <button className={styles.primary} type="submit"><Search size={16} aria-hidden="true" /> Search</button>
      </form>
      {query && <StudentSearchResults query={query} onSelect={onSelect} omit={omit} />}
    </div>
  );
}

function Options({ values, current, empty }: { values: readonly string[]; current: string; empty: string }) {
  return <>
    <option value="">{empty}</option>
    {current && !values.includes(current) && <option value={current}>{current} (on record)</option>}
    {values.map((value) => <option key={value} value={value}>{value}</option>)}
  </>;
}

export function ProfileEditor({ view, enabled, busy, save, reviewing = false }: EditorProps) {
  const { profile } = view;
  const [college, setCollege] = useState(profile.college);
  const [course, setCourse] = useState(profile.course);
  const [branch, setBranch] = useState(profile.branch);
  const [batch, setBatch] = useState(profile.batch);
  const [semester, setSemester] = useState(profile.semester);
  const [editRoll, setEditRoll] = useState(false);
  const [roll, setRoll] = useState("");
  const [error, setError] = useState("");
  const prefix = rollNumberPrefix(branch, college);
  const preview = prefix !== null && batch && /^\d{2}$/.test(roll) ? generateRollNumber(prefix, roll, batch) : "";
  const personal = [
    { key: "fullName", label: "Full name", type: "text", length: 120 },
    { key: "email", label: "Email", type: "email", length: 254 },
    { key: "phone", label: "Phone", type: "tel", length: 40 },
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "");
    const rollNumberInput: ProfileAction["profile"]["rollNumberInput"] = !editRoll ? { mode: "keep" }
      : prefix === null ? { mode: "manual", rollNumber: roll }
        : { mode: "generated", studentNumber: roll };
    setError("");
    try {
      await save({
        kind: "profile",
        profile: {
          fullName: read("fullName"), email: read("email"), phone: read("phone"),
          college, course, branch, batch, semester, rollNumberInput,
        },
      });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <form onSubmit={submit} className={styles.stack} aria-label="Student details">
      <fieldset className={`${styles.formGrid} ${local.profileControl}`} disabled={!enabled || busy}>
        {personal.map(({ key, label, type, length }) => (
          <label className={styles.field} key={key}>
            <span>{label}</span>
            <input type={type} name={key} required maxLength={length} defaultValue={profile[key]} />
          </label>
        ))}
        <label className={styles.field}>
          <span>College</span>
          <input value={college} required maxLength={160} onChange={(event) => { setCollege(event.target.value); setRoll(""); }} />
        </label>
        <label className={styles.field}>
          <span>Course</span>
          <select value={course} onChange={(event) => {
            setCourse(event.target.value);
            if (!semestersForCourse(event.target.value).includes(semester)) setSemester("");
          }}>
            <Options values={registrationOptions.course} current={profile.course} empty="Not recorded" />
          </select>
        </label>
        <label className={styles.field}>
          <span>Branch</span>
          <select value={branch} onChange={(event) => { setBranch(event.target.value); setRoll(""); }} required>
            <Options values={registrationOptions.branch} current={profile.branch} empty="Select a branch" />
          </select>
        </label>
        <label className={styles.field}>
          <span>Batch</span>
          <select value={batch} onChange={(event) => setBatch(event.target.value)}>
            <Options values={registrationOptions.batch} current={profile.batch} empty="Not recorded" />
          </select>
        </label>
        <label className={styles.field}>
          <span>Semester</span>
          <select value={semester} disabled={!course} onChange={(event) => setSemester(event.target.value)}>
            <Options values={semestersForCourse(course)} current={course === profile.course ? profile.semester : ""} empty="Not recorded" />
          </select>
        </label>
        <label className={`${styles.checkField} ${styles.fullWidth}`}>
          <input type="checkbox" checked={editRoll} onChange={(event) => setEditRoll(event.target.checked)} />
          <span>Change roll number <code>{profile.rollNumber}</code></span>
        </label>
        {editRoll && <label className={styles.field}>
          <span>{prefix === null ? "Complete official roll number" : "Middle two digits"}</span>
          <input value={roll} required maxLength={prefix === null ? 80 : 2} inputMode={prefix === null ? "text" : "numeric"}
            pattern={prefix === null ? undefined : "[0-9]{2}"} onChange={(event) => setRoll(event.target.value)} />
          {preview && <small aria-live="polite">Generated roll number {preview}</small>}
        </label>}
      </fieldset>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} disabled={!enabled || busy} type="submit">
          {reviewing ? "Approve and update details" : "Save student details"}
        </button>
      </div>
    </form>
  );
}

export function ParticipationSummary({ view }: { view: ManagementView }) {
  if (!view.participation.length) return <p className={styles.muted}>No registrations on record.</p>;
  return (
    <ul className={local.recordsList} aria-label="Event participation">
      {view.participation.map(({ event, status, registrationId, createdAt }) => (
        <li key={event}>
          <div><strong>{events[event].title}</strong><small>{registrationId} · {formatTimestamp(createdAt)} IST</small></div>
          <span className={status === "cancelled" ? local.badgeWithdrawn : local.badgeActive}>{participationStatus(status)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ParticipationEditor({ view, enabled, busy, save, reviewing = false, requested, enforceAvailability = false, teamOnly = false }:
  EditorProps & { requested?: readonly EventSlug[]; enforceAvailability?: boolean; teamOnly?: boolean }) {
  const active = view.participation.filter((row) => row.status === "registered").map((row) => row.event);
  const [selected, setSelected] = useState<EventSlug[]>(() => teamOnly ? active.includes("agentic-ai") ? active : [...active, "agentic-ai"] : [...(requested ?? active)]);
  const [mode, setMode] = useState<TeamMode>("");
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const [error, setError] = useState("");
  const withdrawals = active.filter((slug) => !selected.includes(slug));
  const requiresTeam = selected.includes("agentic-ai") && (!view.team || teamOnly);
  const hasChanges = active.length !== selected.length || active.some((slug) => !selected.includes(slug)) || Boolean(mode);
  const existingSelectionConfirmed = reviewing && requested !== undefined && !hasChanges;
  const closedAdd = enforceAvailability && selected.some((slug) => !active.includes(slug) && !view.openEvents.includes(slug));

  function toggle(slug: EventSlug, checked: boolean) {
    setSelected((current) => checked ? [...current, slug] : current.filter((event) => event !== slug));
    setConfirmWithdrawal(false);
    if (slug === "agentic-ai" && !checked) setMode("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const team = mode === "join-team" ? { mode, teamCode: String(form.get("teamCode") ?? "") } as const
      : mode === "create-team" ? { mode, teamName: String(form.get("teamName") ?? "") } as const : undefined;
    if (team?.mode === "create-team") {
      const name = teamNameSchema.safeParse(team.teamName);
      if (!name.success) {
        setError(name.error.issues[0].message);
        return;
      }
    }
    setError("");
    try {
      await save({
        kind: "participation", events: selected, confirmWithdrawal,
        ...(confirmWithdrawal && { expectedWithdrawals: withdrawals }),
        ...(team && { team }),
      });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <form className={styles.stack} aria-label={teamOnly ? "Change team" : "Edit event participation"} onSubmit={submit}>
      <fieldset className={`${styles.stack} ${local.profileControl}`} disabled={!enabled || busy}>
        {!teamOnly && (
          <fieldset className={local.checkboxStack}>
            <legend>{requested ? "Requested event participation" : "Events to keep or enter"}</legend>
            {eventSlugs.map((slug) => {
              const closed = enforceAvailability && !active.includes(slug) && !view.openEvents.includes(slug);
              return <label className={styles.checkField} key={slug}>
                <input type="checkbox" checked={selected.includes(slug)} disabled={requested !== undefined || closed}
                  onChange={(event) => toggle(slug, event.target.checked)} />
                <span>{events[slug].title}{closed && <small> · Entry closed</small>}</span>
              </label>;
            })}
          </fieldset>
        )}
        {selected.includes("agentic-ai") && (
          <>
            <label className={styles.field}>
              <span>{events["agentic-ai"].title} team</span>
              <select value={mode} required={requiresTeam} onChange={(event) => setMode(event.target.value as TeamMode)}>
                <option value="">{requiresTeam ? "Select a team option" : "Keep current team"}</option>
                <option value="join-team">Join an existing team</option>
                <option value="create-team">Create a team</option>
              </select>
            </label>
            {mode && <label className={styles.field}>
              <span>{mode === "join-team" ? "Existing team code" : "New team name"}</span>
              <input required name={mode === "join-team" ? "teamCode" : "teamName"} maxLength={mode === "join-team" ? 32 : 60} />
            </label>}
            {teamOnly && !view.team && <p className={local.statusNotice}>Joining or creating this team also adds a {events["agentic-ai"].title} entry.</p>}
          </>
        )}
        {withdrawals.length > 0 && (
          <label className={`${styles.checkField} ${styles.openGate}`}>
            <input type="checkbox" checked={confirmWithdrawal} onChange={(event) => setConfirmWithdrawal(event.target.checked)} required />
            <span>Confirm withdrawal from {withdrawals.map((slug) => events[slug].title).join(", ")}.</span>
          </label>
        )}
      </fieldset>
      {closedAdd && <p className={local.statusNotice}>A requested competition is closed for entry.</p>}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} type="submit"
          disabled={!enabled || busy || (!hasChanges && !existingSelectionConfirmed) || closedAdd || (requiresTeam && !mode)}>
          {existingSelectionConfirmed ? "Confirm existing participation" : reviewing ? "Approve changes" : teamOnly ? "Save team change" : "Save participation"}
        </button>
      </div>
    </form>
  );
}

function AddMember({ view, enabled, busy, save }: EditorProps) {
  const [member, setMember] = useState<StudentSearchResult | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  if (!view.team || view.team.members.length >= agenticTeamCapacity) return null;

  async function add() {
    if (!member || !consent) return;
    setError("");
    try {
      await save({ kind: "add-member", memberId: member.id, consentConfirmed: true });
      setMember(null);
      setConsent(false);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <details className={styles.stack}>
      <summary>Add a member</summary>
      <div className={styles.stack}>
        <StudentSearch omit={view.team.members.map(({ id }) => id)} onSelect={(student) => { setMember(student); setConsent(false); }} />
        {member && (
          <>
            <p><strong>{member.fullName}</strong> · {member.rollNumber}</p>
            <label className={`${styles.checkField} ${styles.openGate}`}>
              <input type="checkbox" checked={consent} disabled={!enabled || busy} onChange={(event) => setConsent(event.target.checked)} />
              <span>I verified this student’s identity and consent to join the team.</span>
            </label>
            <div className={styles.actions}>
              <button className={styles.primary} type="button" disabled={!enabled || busy || !consent} onClick={add}>Add member</button>
            </div>
          </>
        )}
        {error && <p className={styles.errorText} role="alert">{error}</p>}
      </div>
    </details>
  );
}

export function TeamEditor(props: EditorProps & { enforceAvailability?: boolean }) {
  const { view, enabled, busy, save, reviewing } = props;
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [change, setChange] = useState<{ kind: "transfer-leadership" | "remove-member"; id: string; name: string }
    | { kind: "leave-team" } | null>(null);
  const team = view.team;
  const [recruitment, setRecruitment] = useState<"closed" | "open" | "paused">(team?.recruitmentStatus ?? "closed");
  const [recruitmentReason, setRecruitmentReason] = useState("");
  const managesTeam = !reviewing || team?.members.some((member) => member.isSelf && member.isLeader);
  const needsTransfer = team && team.members.length > 1 && team.members.some((member) => member.isSelf && member.isLeader);

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const teamName = teamNameSchema.safeParse(new FormData(event.currentTarget).get("teamName"));
    if (!teamName.success) {
      setError(teamName.error.issues[0].message);
      return;
    }
    try {
      await save({ kind: "rename-team", teamName: teamName.data });
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function setRecruitmentStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const reason = recruitmentReason.trim();
    try {
      await save({
        kind: "set-recruitment", status: recruitment,
        ...(reason && { emergency: { reason } }),
      });
      setRecruitmentReason("");
    } catch (reason_) {
      setError(errorMessage(reason_));
    }
  }

  async function copy() {
    if (!team) return;
    try {
      await navigator.clipboard.writeText(team.code);
      setCopyStatus("Team code copied.");
    } catch {
      setCopyStatus("Select and copy the displayed team code.");
    }
  }

  async function confirm() {
    if (!change) return;
    if (change.kind === "leave-team") {
      const events = view.participation.filter((row) => row.status === "registered" && row.event !== "agentic-ai").map((row) => row.event);
      await save({ kind: "participation", events, confirmWithdrawal: true, expectedWithdrawals: ["agentic-ai"] });
    } else {
      await save(change.kind === "remove-member" ? { kind: change.kind, memberId: change.id, confirm: true }
        : { kind: change.kind, memberId: change.id });
    }
    setChange(null);
  }

  if (!team) return <div className={styles.stack}>
    <p className={styles.muted}>This student has no active {events["agentic-ai"].title} team.</p>
    <ParticipationEditor {...props} teamOnly />
  </div>;

  const confirmation = change?.kind === "leave-team" ? {
    title: "Leave this team?", action: "Leave team",
    message: `This student will leave the team and their ${events["agentic-ai"].title} registration will await a new team. Their other entries and registration history will be retained.`,
  } : change?.kind === "remove-member" ? {
    title: "Remove team member?", action: "Remove member",
    message: `${change.name} will leave the team and their ${events["agentic-ai"].title} registration will await a new team. Their other entries will remain active.`,
  } : change ? {
    title: "Transfer leadership?", action: "Transfer leadership",
    message: `${change.name} will become the team leader. The existing team code will remain the same.`,
  } : null;

  return (
    <div className={styles.stack}>
      <div className={local.recordSummary}>
        <div><strong>{team.name}</strong><p>{team.members.length} of {agenticTeamCapacity} members</p></div>
        <button className={styles.secondary} type="button" onClick={copy} aria-label="Copy team code">
          <Copy size={16} aria-hidden="true" /> <code>{team.code}</code>
        </button>
      </div>
      {copyStatus && <p className={styles.muted} role="status">{copyStatus}</p>}
      {managesTeam && <form className={local.searchForm} onSubmit={rename}>
        <label className={styles.field}>
          <span>Team name</span>
          <input name="teamName" defaultValue={team.name} key={team.name} maxLength={60} required disabled={!enabled || busy} />
        </label>
        <button type="submit" className={styles.primary} disabled={!enabled || busy}>Rename team</button>
      </form>}
      {managesTeam && (
        <form className={styles.stack} onSubmit={setRecruitmentStatus} aria-label="Team recruitment">
          <div className={local.recordSummary}>
            <strong>Recruitment</strong>
            <span className={styles.badge}>{team.recruitmentStatus === "open" ? "Open" : team.recruitmentStatus === "paused" ? "Paused" : "Closed"}</span>
          </div>
          <div className={local.searchForm}>
            <label className={styles.field}>
              <span>Recruitment status</span>
              <select value={recruitment} onChange={(event) => setRecruitment(event.target.value as typeof recruitment)} disabled={!enabled || busy}>
                <option value="closed">Closed</option>
                <option value="open">Open</option>
                <option value="paused">Paused</option>
              </select>
            </label>
            <button type="submit" className={styles.primary} disabled={!enabled || busy || recruitment === (team.recruitmentStatus ?? "closed")}>
              Save recruitment
            </button>
          </div>
          <label className={styles.field}>
            <span>Emergency override reason (only after the joining deadline)</span>
            <input value={recruitmentReason} maxLength={500} onChange={(event) => setRecruitmentReason(event.target.value)} disabled={!enabled || busy} />
          </label>
        </form>
      )}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <ul className={local.recordsList} aria-label="Team members">
        {team.members.map((member) => (
          <li key={member.id}>
            <div><strong>{member.name}{member.isSelf && " · Selected student"}</strong><small>{member.isLeader ? "Team leader" : "Member"}</small></div>
            {managesTeam && !member.isLeader && <div className={styles.actions}>
              <button type="button" className={styles.secondary} disabled={!enabled || busy}
                onClick={() => setChange({ kind: "transfer-leadership", id: member.id, name: member.name })}>Make leader</button>
              <button type="button" className={styles.danger} disabled={!enabled || busy}
                onClick={() => setChange({ kind: "remove-member", id: member.id, name: member.name })}>Remove</button>
            </div>}
          </li>
        ))}
      </ul>
      {managesTeam && <AddMember {...props} />}
      {!needsTransfer && <details className={styles.stack}>
        <summary>Switch this student’s team</summary>
        <ParticipationEditor {...props} teamOnly />
      </details>}
      {needsTransfer ? <p className={local.statusNotice}>Transfer leadership before this student leaves the team.</p> : (
        <div className={styles.actions}>
          <button className={styles.danger} type="button" disabled={!enabled || busy} onClick={() => setChange({ kind: "leave-team" })}>
            Leave team and withdraw entry
          </button>
        </div>
      )}
      {confirmation && <ConfirmDialog title={confirmation.title} action={confirmation.action} onClose={() => setChange(null)} onConfirm={confirm}>
        {confirmation.message}
      </ConfirmDialog>}
    </div>
  );
}

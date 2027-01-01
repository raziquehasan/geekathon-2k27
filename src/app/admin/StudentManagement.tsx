"use client";

import { useEffect, useRef, useState } from "react";
import { events } from "@/lib/events";
import type { ChangeRequestRow, ManagementAction, ManagementView } from "@/lib/management-types";
import { adminRequest, errorMessage, formatTimestamp, useAdminData } from "./admin-data";
import { ConfirmDialog, DataState } from "./AdminUi";
import {
  ParticipationEditor, ParticipationSummary, ProfileEditor, StudentSearch, TeamEditor, type SaveStudentAction,
} from "./StudentEditor";
import styles from "./admin.module.css";
import local from "./studentManagement.module.css";

type Notify = (message: string) => void;
type RecordSection = "profile" | "participation" | "team" | "history";

const recordSections: Record<RecordSection, string> = {
  profile: "Personal details",
  participation: "Participation",
  team: "Team",
  history: "History",
};
const requestCategories = {
  profile: "Update personal details",
  participation: "Change event participation",
  team: "Manage a team",
  recruitment: "Team recruitment",
  review: "Review registration details",
};
const requestStatuses = { pending: "Pending verification", applied: "Completed", declined: "Declined" };

function StudentSummary({ profile }: Pick<ManagementView, "profile">) {
  return (
    <dl className={styles.detailsGrid}>
      <div><dt>Student</dt><dd><strong>{profile.fullName}</strong></dd></div>
      <div><dt>Roll number</dt><dd><code>{profile.rollNumber}</code></dd></div>
      <div><dt>Stored contact</dt><dd>{profile.email}<br />{profile.phone}</dd></div>
      <div><dt>College</dt><dd>{profile.college || "Not recorded"}</dd></div>
    </dl>
  );
}

function History({ view }: { view: ManagementView }) {
  if (!view.history.length) return <p className={styles.muted}>No recorded changes for this student.</p>;
  return (
    <ul className={local.recordsList} aria-label="Registration modification history">
      {view.history.map(({ id, action, fields, events: slugs, createdAt }) => (
        <li key={id}>
          <div>
            <strong>{action}</strong>
            {(fields?.length || slugs?.length) ? <small>
              {[...(slugs ?? []).map((slug) => events[slug].title), ...(fields ?? [])].join(" · ")}
            </small> : null}
          </div>
          <time dateTime={createdAt}>{formatTimestamp(createdAt)} IST</time>
        </li>
      ))}
    </ul>
  );
}

function StudentRecord({ studentId, notify, onClose }: { studentId: string; notify: Notify; onClose: () => void }) {
  const [section, setSection] = useState<RecordSection>("profile");
  const [busy, setBusy] = useState(false);
  const record = useAdminData<ManagementView>(`student-management/${studentId}`);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  async function save(action: ManagementAction) {
    setBusy(true);
    notify("");
    try {
      await adminRequest(`student-management/${studentId}`, { method: "PATCH", body: JSON.stringify(action) });
      record.refresh();
      notify("Student record updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.settingsPanel} ${local.recordPanel}`} aria-labelledby="student-record-title">
      <div className={local.recordSummary}>
        <h2 id="student-record-title" ref={heading} tabIndex={-1}>Student record</h2>
        <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Close record</button>
      </div>
      {record.data ? (
        <>
          <StudentSummary profile={record.data.profile} />
          <div className={local.sectionSwitch} role="group" aria-label="Student record sections">
            {(Object.entries(recordSections) as [RecordSection, string][]).map(([key, label]) => (
              <button className={styles.secondary} key={key} type="button" aria-pressed={section === key}
                disabled={busy} onClick={() => setSection(key)}>{label}</button>
            ))}
          </div>
          {section === "profile" && <ProfileEditor view={record.data} enabled busy={busy} save={save} />}
          {section === "participation" && <>
            <ParticipationSummary view={record.data} />
            <ParticipationEditor view={record.data} enabled busy={busy} save={save} />
          </>}
          {section === "team" && <TeamEditor view={record.data} enabled busy={busy} save={save} />}
          {section === "history" && <History view={record.data} />}
        </>
      ) : <DataState {...record} />}
    </section>
  );
}

export function StudentRecords({ initialStudentId, notify }: { initialStudentId?: string; notify: Notify }) {
  const [selectedId, setSelectedId] = useState(initialStudentId ?? "");
  return (
    <div className={styles.stack}>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="student-search-title">
        <h2 id="student-search-title">Find a student</h2>
        <StudentSearch onSelect={(student) => setSelectedId(student.id)} />
      </section>
      {selectedId && <StudentRecord key={selectedId} studentId={selectedId} notify={notify} onClose={() => setSelectedId("")} />}
    </div>
  );
}

function VerifyRequest({ request, studentId, busy, approve }: {
  request: ChangeRequestRow; studentId: string; busy: boolean; approve: (action?: ManagementAction) => Promise<void>;
}) {
  const student = useAdminData<ManagementView>(`student-management/${studentId}`);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  if (!student.data) return <DataState {...student} />;
  const view = student.data;
  const enabled = verified;
  const save: SaveStudentAction = async (action) => approve(action);

  async function completeReview() {
    setError("");
    try {
      await approve();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <div className={styles.stack}>
      <StudentSummary profile={view.profile} />
      <ParticipationSummary view={view} />
      {view.team && <p><strong>Current team</strong> {view.team.name}</p>}
      {request.category === "review" && view.team && (
        <ul className={local.recordsList} aria-label="Current team roster">
          {view.team.members.map((member) => <li key={member.id}>
            <strong>{member.name}</strong><span>{member.isLeader ? "Team leader" : "Member"}</span>
          </li>)}
        </ul>
      )}
      {!view.editingOpen && (
        <p className={local.statusNotice}>The student editing deadline has passed. Requests submitted before the deadline remain available for verification and approval.</p>
      )}
      <label className={`${styles.checkField} ${styles.openGate} ${local.verifiedGate}`}>
        <input type="checkbox" checked={verified} disabled={busy} onChange={(event) => setVerified(event.target.checked)} />
        <span>I checked the student’s college ID in person, matched the existing record, and verified their authority for this request.</span>
      </label>
      {request.category !== "review" && <p className={local.statusNotice}>Applying a change completes this request.</p>}
      {request.category === "profile" && <ProfileEditor key={request.id} view={view} enabled={enabled} busy={busy} save={save} reviewing />}
      {request.category === "participation" && (
        <ParticipationEditor key={request.id} requested={request.requestedEvents} view={view}
          enabled={enabled} busy={busy} save={save} enforceAvailability reviewing />
      )}
      {request.category === "team" && <TeamEditor key={request.id} view={view} enabled={enabled} busy={busy} save={save} enforceAvailability reviewing />}
      {request.category === "recruitment" && request.recruitmentAction && (
        <RecruitmentResolution key={request.id} request={request} view={view} enabled={enabled} busy={busy} approve={approve} />
      )}
      {request.category === "review" && (
        <div className={styles.actions}>
          <button className={styles.primary} type="button" disabled={!enabled || busy} onClick={completeReview}>Complete verified review</button>
        </div>
      )}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
    </div>
  );
}

const recruitmentLabels = { open: "Open recruitment", pause: "Pause recruitment", resume: "Resume recruitment" } as const;

function RecruitmentResolution({ request, view, enabled, busy, approve }: {
  request: ChangeRequestRow; view: ManagementView; enabled: boolean; busy: boolean;
  approve: (action?: ManagementAction) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const action = request.recruitmentAction;
  if (!action) return null;
  const status = action === "pause" ? "paused" : "open";
  const current = view.team?.recruitmentStatus ?? "closed";

  async function apply() {
    setError("");
    try {
      await approve({
        kind: "set-recruitment", status,
        ...(reason.trim() && { emergency: { reason: reason.trim() } }),
      });
    } catch (reason_) {
      setError(errorMessage(reason_));
    }
  }

  return (
    <div className={styles.stack} aria-label="Recruitment request resolution">
      <p><strong>Requested change:</strong> {recruitmentLabels[action]}</p>
      <p className={styles.muted}>
        Current recruitment status: {current === "open" ? "Open" : current === "paused" ? "Paused" : "Closed"}.
        {" "}Only the verified team leader may change recruitment. After the joining deadline, record an emergency reason to override.
      </p>
      <label className={styles.field}>
        <span>Emergency override reason (optional before the deadline, required after)</span>
        <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} disabled={!enabled || busy} />
      </label>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} type="button" disabled={!enabled || busy || !view.team} onClick={apply}>
          Verify and apply recruitment change
        </button>
      </div>
    </div>
  );
}

function RequestDetails({ request, complete, onClose }: {
  request: ChangeRequestRow; complete: (status: "applied" | "declined") => void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = request.status === "pending";
  useEffect(() => { heading.current?.focus(); }, []);

  async function resolve(decision: "applied" | "declined", action?: ManagementAction) {
    setBusy(true);
    try {
      await adminRequest(`change-requests/${request.id}`, {
        method: "PATCH", body: JSON.stringify({ decision, verified: decision === "applied", ...(action && { action }) }),
      });
      complete(decision);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${styles.panel} ${styles.settingsPanel} ${local.requestPanel}`} aria-labelledby="change-request-title">
      <div className={local.recordSummary}>
        <h2 id="change-request-title" ref={heading} tabIndex={-1}>{requestCategories[request.category]}</h2>
        <button className={styles.secondary} type="button" disabled={busy} onClick={onClose}>Close request</button>
      </div>
      <div className={local.recordSummary}>
        <p><code>{request.registrationId}</code> · {formatTimestamp(request.createdAt)} IST</p>
        <span className={styles.badge}>{requestStatuses[request.status]}</span>
      </div>
      <p className={local.requestMessage}>{request.message}</p>
      {request.requestedEvents && <div>
        <strong>Requested events</strong>
        <p className={styles.muted}>{request.requestedEvents.map((slug) => events[slug].title).join(", ") || "Withdraw from all events"}</p>
      </div>}
      {request.recruitmentAction && <div>
        <strong>Requested recruitment change</strong>
        <p className={styles.muted}>{recruitmentLabels[request.recruitmentAction]}</p>
      </div>}
      {pending && (
        <>
          {request.studentId ? (
            <VerifyRequest request={request} studentId={request.studentId} busy={busy} approve={(action) => resolve("applied", action)} />
          ) : <p className={local.statusNotice}>The registration reference has no matching record. Ask the student to bring their confirmation to the organizers.</p>}
          <div className={styles.actions}>
            <button className={styles.danger} type="button" disabled={busy} onClick={() => setDeclining(true)}>Decline request</button>
          </div>
        </>
      )}
      {declining && <ConfirmDialog title="Decline this request?" action="Decline request" onClose={() => setDeclining(false)}
        onConfirm={() => resolve("declined")}>The request will stay in the queue history.</ConfirmDialog>}
    </section>
  );
}

export function ChangeRequests({ notify }: { notify: Notify }) {
  const [showResolved, setShowResolved] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const data = useAdminData<ChangeRequestRow[]>(`change-requests?status=${showResolved ? "resolved" : "pending"}&page=${page}`);
  const rows = data.data ?? [];
  const selected = rows.find(({ id }) => id === selectedId);

  function close() {
    setSelectedId(null);
  }

  function showQueue(resolved: boolean) {
    setShowResolved(resolved);
    setPage(0);
    close();
  }

  function changePage(next: number) {
    setPage(next);
    close();
  }

  function complete(status: "applied" | "declined") {
    close();
    if (rows.length === 1 && page > 0) setPage(page - 1);
    else data.refresh();
    notify(status === "applied" ? "Verified request completed." : "Request declined.");
  }

  return (
    <div className={styles.stack}>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="change-queue-title">
        <div className={local.recordSummary}>
          <h2 id="change-queue-title">Registration change requests</h2>
          <div className={local.sectionSwitch} role="group" aria-label="Change request status">
            <button type="button" className={styles.secondary} aria-pressed={!showResolved}
              onClick={() => showQueue(false)}>Pending</button>
            <button type="button" className={styles.secondary} aria-pressed={showResolved}
              onClick={() => showQueue(true)}>Resolved</button>
          </div>
        </div>
        {!data.data ? <DataState {...data} /> : rows.length ? <ul className={`${local.recordsList} ${local.requestList}`}>
          {rows.map((request) => (
            <li key={request.id}>
              <div>
                <strong>{requestCategories[request.category]}</strong>
                <small>{request.registrationId} · {formatTimestamp(request.createdAt)} IST · {requestStatuses[request.status]}</small>
              </div>
              <button className={styles.secondary} type="button" data-selected={request.id === selectedId}
                aria-expanded={request.id === selectedId} onClick={() => setSelectedId(request.id)}>View request</button>
            </li>
          ))}
        </ul> : <p className={styles.muted}>{page > 0 ? "No requests on this page." : showResolved ? "No resolved requests." : "No requests awaiting verification."}</p>}
        {(page > 0 || rows.length === 50) && <nav className={styles.actionSplit} aria-label="Change requests pages">
          <span className={styles.muted} role="status">Page {page + 1}</span>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={page === 0 || !data.data} onClick={() => changePage(page - 1)}>Previous</button>
            <button type="button" className={styles.secondary} disabled={rows.length !== 50} onClick={() => changePage(page + 1)}>Next</button>
          </div>
        </nav>}
      </section>
      {selected && <RequestDetails key={selected.id} request={selected} complete={complete} onClose={close} />}
    </div>
  );
}

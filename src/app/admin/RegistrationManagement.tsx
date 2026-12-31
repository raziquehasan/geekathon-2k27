"use client";

import { ArrowDownToLine, Search, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { events, eventSlugs, type EventSlug } from "@/lib/events";
import { legacyCombinedBranch, registrationOptions, semestersByCourse } from "@/lib/registration-options";
import {
  adminRequest, formatTimestamp, useAdminData, type Participant, type Registration, type Team,
} from "./admin-data";
import { ConfirmDialog, DataState, Modal } from "./AdminUi";
import { participationStatus } from "./StudentEditor";
import styles from "./admin.module.css";
import local from "./studentManagement.module.css";

const emptyFilters = { q: "", event: "", status: "", course: "", branch: "", batch: "", semester: "", college: "" };

function eventTitle(event: Registration["event"]) {
  return events[event === "dsa" ? "dsa-challenge" : event].title;
}

function Basics({ record }: { record: Registration }) {
  return (
    <dl className={styles.detailsGrid}>
      <div><dt>Registration ID</dt><dd><code>{record.registrationId}</code></dd></div>
      <div><dt>Competition</dt><dd>{eventTitle(record.event)}</dd></div>
      <div><dt>Registered (IST)</dt><dd>{formatTimestamp(record.createdAt)}</dd></div>
      <div><dt>Status</dt><dd>{participationStatus(record.status)}</dd></div>
      {record.team && (
        <>
          <div><dt>Team</dt><dd>{record.team.teamName}</dd></div>
          <div><dt>Team code</dt><dd><code>{record.team.teamCode}</code></dd></div>
        </>
      )}
    </dl>
  );
}

function RegistrationDetails({ record, onClose, onManage, onWithdraw }: {
  record: Registration; onClose: () => void; onManage: (studentId: string) => void; onWithdraw: () => void;
}) {
  const student = record.student;
  return (
    <Modal title="Registration details" onClose={onClose}>
      <Basics record={record} />
      {student ? (
        <dl className={styles.detailsGrid}>
          <div><dt>Student</dt><dd>{student.fullName}</dd></div>
          <div><dt>Roll number</dt><dd>{student.rollNumber}</dd></div>
          <div><dt>Email</dt><dd>{student.email}</dd></div>
          <div><dt>Phone</dt><dd>{student.phone}</dd></div>
          <div><dt>College</dt><dd>{student.college}</dd></div>
          <div><dt>Academic details</dt><dd>{[student.course, student.branch, student.batch, student.semesterOrYear].filter(Boolean).join(" · ") || "Not recorded"}</dd></div>
        </dl>
      ) : <p className={styles.muted}>Participant details are unavailable.</p>}
      <div className={styles.actionSplit}>
        {record.status !== "cancelled" && <button type="button" className={styles.danger} onClick={onWithdraw}>Withdraw from event</button>}
        {student && <button type="button" className={styles.primary} onClick={() => onManage(student._id)}>Manage student</button>}
      </div>
    </Modal>
  );
}

export function Registrations({ initialSearch, fixedEvent, notify, onManage }: {
  initialSearch: string; fixedEvent?: EventSlug; notify: (message: string) => void; onManage: (studentId: string) => void;
}) {
  const [filters, setFilters] = useState({ ...emptyFilters, q: initialSearch, event: fixedEvent || "" });
  const [applied, setApplied] = useState(filters);
  const [selected, setSelected] = useState<Registration | null>(null);
  const [pendingWithdrawal, setPendingWithdrawal] = useState<Registration | null>(null);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(applied)) {
    if (value.trim()) params.set(key, value.trim());
  }
  const query = params.toString();
  const data = useAdminData<Registration[]>(`registrations?${query}`);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied(filters);
  }

  function clearFilters() {
    const reset = { ...emptyFilters, event: fixedEvent || "" };
    setFilters(reset);
    setApplied(reset);
  }

  async function withdraw(record: Registration) {
    await adminRequest(`registrations/${record._id}`, { method: "DELETE" });
    setPendingWithdrawal(null);
    data.refresh();
    notify("Registration withdrawn.");
  }

  return (
    <div className={styles.stack}>
      <form className={`${styles.panel} ${styles.filters}`} onSubmit={apply} aria-label="Filter registrations">
        <label className={`${styles.field} ${styles.searchField}`}>
          <span>Search</span>
          <input type="search" placeholder="Name, email, phone, roll number, or registration ID" value={filters.q} onChange={(event) => setFilters({ ...filters, q: event.target.value })} />
        </label>
        {!fixedEvent && (
          <label className={styles.field}>
            <span>Competition</span>
            <select value={filters.event} onChange={(event) => setFilters({ ...filters, event: event.target.value })}>
              <option value="">All competitions</option>
              {eventSlugs.map((slug) => <option value={slug} key={slug}>{events[slug].title}</option>)}
            </select>
          </label>
        )}
        <label className={styles.field}>
          <span>Participation status</span>
          <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">Active and withdrawn</option>
            <option value="registered">Active</option>
            <option value="cancelled">Withdrawn</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>Course</span>
          <select value={filters.course} onChange={(event) => setFilters({ ...filters, course: event.target.value })}>
            <option value="">All courses</option>
            {registrationOptions.course.map((course) => <option key={course} value={course}>{course}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          <span>Branch</span>
          <input list="registration-branch-options" value={filters.branch} onChange={(event) => setFilters({ ...filters, branch: event.target.value })} />
        </label>
        <datalist id="registration-branch-options">
          {registrationOptions.branch.map((branch) => <option key={branch} value={branch} />)}
          <option value={legacyCombinedBranch} label="Existing registrations" />
        </datalist>
        <label className={styles.field}>
          <span>Batch</span>
          <select value={filters.batch} onChange={(event) => setFilters({ ...filters, batch: event.target.value })}>
            <option value="">All batches</option>
            {registrationOptions.batch.map((batch) => <option key={batch} value={batch}>{batch}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          <span>Semester</span>
          <input list="registration-semester-options" value={filters.semester} onChange={(event) => setFilters({ ...filters, semester: event.target.value })} />
        </label>
        <datalist id="registration-semester-options">
          {semestersByCourse["B.Tech"].map((semester) => <option key={semester} value={`Semester ${semester}`} />)}
        </datalist>
        <label className={styles.field}>
          <span>College</span>
          <input value={filters.college} onChange={(event) => setFilters({ ...filters, college: event.target.value })} />
        </label>
        <div className={styles.filterActions}>
          <button type="submit" className={styles.primary}><Search size={16} aria-hidden="true" /> Apply filters</button>
          <button type="button" className={styles.secondary} onClick={clearFilters}>Clear</button>
        </div>
      </form>
      <section className={styles.panel} aria-labelledby="participants-title">
        <div className={styles.panelHeading}>
          <div>
            <h2 id="participants-title">Registrations</h2>
            {data.data && <p className={styles.muted}>
              {data.data.filter((record) => record.status !== "cancelled").length.toLocaleString("en-IN")} active · {data.data.filter((record) => record.status === "cancelled").length.toLocaleString("en-IN")} withdrawn
            </p>}
          </div>
          <a className={styles.secondary} href={`/api/admin/registrations/export?${query}`} download>
            <ArrowDownToLine size={16} aria-hidden="true" /> Export CSV
          </a>
        </div>
        {!data.data ? <DataState {...data} /> : data.data.length ? (
          <div className={styles.tableScroll} role="region" aria-label="Participants table" tabIndex={0}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Participant</th><th scope="col">Competition</th><th scope="col">Status</th><th scope="col">College</th><th scope="col">Course</th><th scope="col">Registered (IST)</th><th scope="col">Details</th></tr></thead>
              <tbody>
                {data.data.map((record) => (
                  <tr key={record._id}>
                    <td>
                      <strong>{record.student?.fullName || "Participant unavailable"}</strong>
                      <small>{record.student?.rollNumber || record.registrationId}</small>
                      <small>{record.student?.email}</small>
                    </td>
                    <td>{eventTitle(record.event)}<small>{record.registrationId}</small></td>
                    <td><span className={record.status === "cancelled" ? local.badgeWithdrawn : local.badgeActive}>{participationStatus(record.status)}</span></td>
                    <td>{record.student?.college || "Unavailable"}<small>{record.student?.branch} {record.student?.semesterOrYear}</small></td>
                    <td>{record.student?.course || "Not recorded"}</td>
                    <td>{formatTimestamp(record.createdAt)}</td>
                    <td>
                      <button className={styles.secondary} type="button" aria-label={`View registration ${record.registrationId}`} onClick={() => setSelected(record)}>View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>No registrations match these filters.</p>}
      </section>
      {selected && (
        <RegistrationDetails
          record={selected}
          onClose={() => setSelected(null)}
          onManage={onManage}
          onWithdraw={() => { setPendingWithdrawal(selected); setSelected(null); }}
        />
      )}
      {pendingWithdrawal && (
        <ConfirmDialog title="Withdraw from this event?" action="Withdraw registration" onClose={() => setPendingWithdrawal(null)}
          onConfirm={() => withdraw(pendingWithdrawal)}>
          Withdraw {pendingWithdrawal.student?.fullName || "this participant"} from {eventTitle(pendingWithdrawal.event)}?
          {" "}The registration ID and history will be retained.
          {pendingWithdrawal.team && " This also removes their membership in this event."}
        </ConfirmDialog>
      )}
    </div>
  );
}

export function Teams({ onInspect }: { onInspect: (studentId: string) => void }) {
  const teams = useAdminData<Team[]>("teams");
  const [selected, setSelected] = useState<Team | null>(null);

  if (!teams.data) return <DataState {...teams} />;

  return (
    <section className={styles.panel} aria-labelledby="teams-title">
      <div className={styles.panelHeading}>
        <div><h2 id="teams-title">Team roster</h2><p className={styles.muted}>{teams.data.filter((team) => team.status !== "cancelled").length} active · {teams.data.filter((team) => team.status === "cancelled").length} closed</p></div>
        <UsersRound size={22} className={styles.accent} aria-hidden="true" />
      </div>
      {teams.data.length ? (
        <div className={styles.tableScroll} role="region" aria-label={`${events["agentic-ai"].title} teams table`} tabIndex={0}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Team</th><th scope="col">Status</th><th scope="col">Leader</th><th scope="col">Size</th><th scope="col">Registered (IST)</th><th scope="col">Members</th></tr></thead>
            <tbody>
              {teams.data.map((team) => (
                <tr key={team._id}>
                  <td><strong>{team.teamName}</strong><small><code>{team.teamCode}</code></small></td>
                  <td><span className={team.status === "cancelled" ? local.badgeWithdrawn : local.badgeActive}>{team.status === "cancelled" ? "Closed" : "Active"}</span></td>
                  <td>{team.leader?.fullName || "Unavailable"}</td>
                  <td>{team.members.length} / 6</td>
                  <td>{formatTimestamp(team.createdAt)}</td>
                  <td><button className={styles.secondary} type="button" aria-label={`View members of ${team.teamName}`} onClick={() => setSelected(team)}>View members</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className={styles.empty}>No teams have registered for {events["agentic-ai"].title}</p>}
      {selected && (
        <Modal title={selected.teamName} onClose={() => setSelected(null)}>
          <dl className={styles.detailsGrid}>
            <div><dt>Team code</dt><dd><code>{selected.teamCode}</code></dd></div>
            <div><dt>Registered (IST)</dt><dd>{formatTimestamp(selected.createdAt)}</dd></div>
            <div><dt>Team size</dt><dd>{selected.members.length} / 6</dd></div>
            <div><dt>Status</dt><dd>{selected.status === "cancelled" ? "Closed" : "Active"}</dd></div>
          </dl>
          <ul className={styles.memberList}>
            {selected.members.map((member: Participant) => (
              <li key={member._id}>
                <div><strong>{member.fullName}</strong><small>{member._id === selected.leader?._id ? "Team leader" : "Team member"} · {member.email}</small></div>
                <button type="button" className={styles.secondary} onClick={() => onInspect(member._id)}>Manage student</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </section>
  );
}

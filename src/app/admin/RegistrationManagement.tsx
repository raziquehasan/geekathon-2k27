"use client";

import { ArrowDownToLine, Search, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { events, eventSlugs, type EventSlug } from "@/lib/events";
import { legacyCombinedBranch, registrationOptions, semestersByCourse, semestersForCourse } from "@/lib/registration-options";
import {
  adminRequest, errorMessage, formatTimestamp, useAdminData, type Participant, type Registration, type Team,
} from "./admin-data";
import { DataState, DeleteDialog, Modal } from "./AdminUi";
import styles from "./admin.module.css";

const participantFields = [
  { key: "fullName", label: "Full name", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone", type: "tel" },
  { key: "college", label: "College", type: "text" },
  { key: "course", label: "Course", options: registrationOptions.course },
  { key: "branch", label: "Branch", options: registrationOptions.branch },
  { key: "batch", label: "Batch", options: registrationOptions.batch },
  { key: "semester", label: "Semester", options: semestersByCourse["B.Tech"] },
  { key: "rollNumber", label: "Roll or registration number", type: "text" },
] as const;

const emptyFilters = { q: "", event: "", course: "", branch: "", batch: "", semester: "", college: "" };

function eventTitle(event: Registration["event"]) {
  return events[event === "dsa" ? "dsa-challenge" : event].title;
}

function Basics({ record }: { record: Registration }) {
  return (
    <dl className={styles.detailsGrid}>
      <div><dt>Registration ID</dt><dd><code>{record.registrationId}</code></dd></div>
      <div><dt>Competition</dt><dd>{eventTitle(record.event)}</dd></div>
      <div><dt>Registered (IST)</dt><dd>{formatTimestamp(record.createdAt)}</dd></div>
      <div><dt>Status</dt><dd>{record.status}</dd></div>
      {record.team && (
        <>
          <div><dt>Team</dt><dd>{record.team.teamName}</dd></div>
          <div><dt>Team code</dt><dd><code>{record.team.teamCode}</code></dd></div>
        </>
      )}
    </dl>
  );
}

function RegistrationEdit({ record, onClose, onSave, onDelete }: {
  record: Registration; onClose: () => void; onSave: () => void; onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [course, setCourse] = useState(record.student?.course ?? "");
  const [semester, setSemester] = useState(record.student?.semester ?? "");

  function startEditing() {
    setCourse(record.student?.course ?? "");
    setSemester(record.student?.semester ?? "");
    setEditing(true);
  }

  function updateCourse(value: string) {
    setCourse(value);
    if (!semestersForCourse(value).includes(semester)) setSemester("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    for (const { key } of participantFields.filter((field) => "options" in field)) {
      if (input.get(key) === (record.student?.[key] ?? "")) input.delete(key);
    }
    setBusy(true);
    setError("");
    try {
      await adminRequest(`registrations/${record._id}`, {
        method: "PATCH",
        body: JSON.stringify(Object.fromEntries(input)),
      });
      onSave();
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? "Edit participant" : "Registration details"} onClose={onClose} busy={busy}>
      <Basics record={record} />
      {editing && record.student ? (
        <form className={styles.stack} onSubmit={save}>
          <p className={styles.muted}>Branch, batch, and semester apply to this registration. For unified registrations, the course is shared across competitions.</p>
          <div className={styles.formGrid}>
            {participantFields.map((field) => {
              const { key, label } = field;
              const value = record.student?.[key] ?? "";
              if (key === "semester") {
                const previous = !value && record.student?.semesterOrYear;
                return (
                  <label className={styles.field} key={key}>
                    <span>{label}</span>
                    <select name={key} value={semester} disabled={!course} required={Boolean(value)}
                      onChange={(event) => setSemester(event.target.value)}>
                      <option value="" disabled>{previous ? `${previous} (existing)` : "Select a semester"}</option>
                      {semestersForCourse(course).map((option) => <option key={option} value={option}>Semester {option}</option>)}
                    </select>
                  </label>
                );
              }
              return (
                <label className={styles.field} key={key}>
                  <span>{label}</span>
                  {"options" in field ? (
                    <select name={key} defaultValue={value} onChange={key === "course" ? (event) => updateCourse(event.target.value) : undefined}>
                      <option value="" disabled>Not recorded</option>
                      {value && !field.options.some((option) => option === value) && <option value={value}>{value} (existing)</option>}
                      {field.options.map((option) => <option value={option} key={option}>{option}</option>)}
                    </select>
                  ) : <input type={field.type} name={key} required defaultValue={value} />}
                </label>
              );
            })}
          </div>
          {error && <p className={styles.errorText} role="alert">{error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancel edit</button>
            <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      ) : (
        <>
          {record.student ? (
            <dl className={styles.detailsGrid}>
              {participantFields.map(({ key, label }) => (
                <div key={key}><dt>{label}</dt><dd>{(key === "semester" ? record.student?.semesterOrYear : record.student?.[key]) || "Not recorded"}</dd></div>
              ))}
            </dl>
          ) : <p className={styles.muted}>Participant details are unavailable.</p>}
          <div className={styles.actionSplit}>
            <button type="button" className={styles.danger} onClick={onDelete}>Delete registration</button>
            {record.student && <button type="button" className={styles.primary} onClick={startEditing}>Edit participant</button>}
          </div>
        </>
      )}
    </Modal>
  );
}

export function Registrations({ initialSearch, fixedEvent, initialEvent, notify }: {
  initialSearch: string; fixedEvent?: EventSlug; initialEvent?: EventSlug; notify: (message: string) => void;
}) {
  const [filters, setFilters] = useState({ ...emptyFilters, q: initialSearch, event: fixedEvent || initialEvent || "" });
  const [applied, setApplied] = useState(filters);
  const [selected, setSelected] = useState<Registration | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<Registration | null>(null);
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

  async function remove(record: Registration) {
    await adminRequest(`registrations/${record._id}`, { method: "DELETE" });
    setPendingDeletion(null);
    data.refresh();
    notify("Registration deleted.");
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
            <h2 id="participants-title">Participants</h2>
            {data.data && <p className={styles.muted}>{data.data.length.toLocaleString("en-IN")} {data.data.length === 1 ? "registration" : "registrations"}</p>}
          </div>
          <a className={styles.secondary} href={`/api/admin/registrations/export?${query}`} download>
            <ArrowDownToLine size={16} aria-hidden="true" /> Export CSV
          </a>
        </div>
        {!data.data ? <DataState {...data} /> : data.data.length ? (
          <div className={styles.tableScroll} role="region" aria-label="Participants table" tabIndex={0}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Participant</th><th scope="col">Competition</th><th scope="col">College</th><th scope="col">Course</th><th scope="col">Registered (IST)</th><th scope="col">Details</th></tr></thead>
              <tbody>
                {data.data.map((record) => (
                  <tr key={record._id}>
                    <td>
                      <strong>{record.student?.fullName || "Participant unavailable"}</strong>
                      <small>{record.student?.rollNumber || record.registrationId}</small>
                      <small>{record.student?.email}</small>
                    </td>
                    <td>{eventTitle(record.event)}<small>{record.registrationId}</small></td>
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
        <RegistrationEdit
          record={selected}
          onClose={() => setSelected(null)}
          onSave={() => { setSelected(null); data.refresh(); notify("Participant information updated."); }}
          onDelete={() => { setPendingDeletion(selected); setSelected(null); }}
        />
      )}
      {pendingDeletion && (
        <DeleteDialog title="Delete registration?" onClose={() => setPendingDeletion(null)} onDelete={() => remove(pendingDeletion)}>
          Delete {pendingDeletion.registrationId} for {pendingDeletion.student?.fullName || "this participant"}?
          {pendingDeletion.team && " This also removes their membership in this event."}
        </DeleteDialog>
      )}
    </div>
  );
}

export function Teams({ onInspect }: { onInspect: (email: string) => void }) {
  const teams = useAdminData<Team[]>("teams");
  const [selected, setSelected] = useState<Team | null>(null);

  if (!teams.data) return <DataState {...teams} />;

  return (
    <section className={styles.panel} aria-labelledby="teams-title">
      <div className={styles.panelHeading}>
        <div><h2 id="teams-title">Team roster</h2><p className={styles.muted}>{teams.data.length} {teams.data.length === 1 ? "team" : "teams"}</p></div>
        <UsersRound size={22} className={styles.accent} aria-hidden="true" />
      </div>
      {teams.data.length ? (
        <div className={styles.tableScroll} role="region" aria-label={`${events["agentic-ai"].title} teams table`} tabIndex={0}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Team</th><th scope="col">Leader</th><th scope="col">Size</th><th scope="col">Registered (IST)</th><th scope="col">Members</th></tr></thead>
            <tbody>
              {teams.data.map((team) => (
                <tr key={team._id}>
                  <td><strong>{team.teamName}</strong><small><code>{team.teamCode}</code></small></td>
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
            <div><dt>Status</dt><dd>{selected.status}</dd></div>
          </dl>
          <ul className={styles.memberList}>
            {selected.members.map((member: Participant) => (
              <li key={member._id}>
                <div><strong>{member.fullName}</strong><small>{member._id === selected.leader?._id ? "Team leader" : "Team member"} · {member.email}</small></div>
                <button type="button" className={styles.secondary} onClick={() => onInspect(member.email)}>Find registration</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </section>
  );
}

"use client";

import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { eventDateParts, isEventDate } from "@/lib/event-dates";
import { deadlineFields, events, eventSlugs, showcasePrizeTitles, type CompetitionSettings, type DeadlineSettings, type EventSlug, type ShowcaseSettings, type SiteSettings } from "@/lib/events";
import {
  adminRequest, errorMessage, useAdminData, type ContentItem,
} from "./admin-data";
import { DataState, DeleteDialog, Modal } from "./AdminUi";
import styles from "./admin.module.css";

const problemFields = [
  { key: "title", label: "Title", multiline: false },
  { key: "category", label: "Category", multiline: false },
  { key: "description", label: "Description", multiline: true },
  { key: "requirements", label: "Requirements", multiline: true },
  { key: "expectedOutcome", label: "Expected outcome", multiline: true },
] as const;

const announcementFields = [
  { key: "title", label: "Title", multiline: false },
  { key: "body", label: "Announcement", multiline: true },
] as const;

const content = {
  problems: { fields: problemFields, plural: "Problem statements", subject: "Problem statement", preview: "description" },
  announcements: { fields: announcementFields, plural: "Announcements", subject: "Announcement", preview: "body" },
} as const;
type Resource = keyof typeof content;

function ContentEditor({ resource, item, onClose, onSaved }: {
  resource: Resource; item: ContentItem | null; onClose: () => void; onSaved: (published: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const config = content[resource];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const published = fields.get("published") === "on";
    const values = Object.fromEntries(config.fields.map(({ key }) => [key, fields.get(key)]));
    setBusy(true);
    setError("");
    try {
      await adminRequest(item ? `${resource}/${item._id}` : resource, {
        method: item ? "PATCH" : "POST",
        body: JSON.stringify({ ...values, published }),
      });
      onSaved(published);
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${item ? "Edit" : "New"} ${config.subject.toLowerCase()}`} onClose={onClose} busy={busy}>
      <form className={styles.stack} onSubmit={save}>
        {config.fields.map(({ key, label, multiline }) => (
          <label key={key} className={styles.field}>
            <span>{label}</span>
            {multiline ? <textarea name={key} rows={3} required={key !== "requirements" && key !== "expectedOutcome"} defaultValue={item?.[key] || ""} /> : <input name={key} required defaultValue={item?.[key] || ""} />}
          </label>
        ))}
        <label className={styles.checkField}>
          <input name="published" type="checkbox" defaultChecked={item?.published} />
          <span>Publish on the public website</span>
        </label>
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ContentManagement({ resource, notify }: { resource: Resource; notify: (message: string) => void }) {
  const items = useAdminData<ContentItem[]>(resource);
  const [editor, setEditor] = useState<{ item: ContentItem | null } | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<ContentItem | null>(null);
  const [changing, setChanging] = useState("");
  const [error, setError] = useState("");
  const config = content[resource];

  async function changePublication(item: ContentItem) {
    const published = !item.published;
    const values = Object.fromEntries(config.fields.map(({ key }) => [key, item[key] || ""]));
    setChanging(item._id);
    setError("");
    try {
      await adminRequest(`${resource}/${item._id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...values, published }),
      });
      items.refresh();
      notify(published ? `${config.subject} published.` : `${config.subject} saved as a draft.`);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setChanging("");
    }
  }

  async function remove(item: ContentItem) {
    await adminRequest(`${resource}/${item._id}`, { method: "DELETE" });
    setPendingDeletion(null);
    items.refresh();
    notify(`${config.subject} deleted.`);
  }

  return (
    <section className={styles.panel} aria-label={config.plural}>
      <div className={styles.panelHeading}>
        <h2>Publication library</h2>
        <button type="button" className={styles.primary} onClick={() => { setError(""); setEditor({ item: null }); }}>
          <Plus size={16} aria-hidden="true" /> New {config.subject.toLowerCase()}
        </button>
      </div>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {!items.data ? <DataState {...items} /> : items.data.length ? (
        <ul className={styles.contentList}>
          {items.data.map((item) => (
            <li key={item._id}>
              <div className={styles.contentMain}>
                <div className={styles.contentTitle}>
                  <h3>{item.title}</h3>
                  <span className={styles.badge} data-published={item.published}>{item.published ? "Published" : "Draft"}</span>
                </div>
                {item.category && <small>{item.category}</small>}
                <p>{item[config.preview]}</p>
              </div>
              <div className={styles.contentActions}>
                <button type="button" className={styles.secondary} onClick={() => { setError(""); setEditor({ item }); }} disabled={Boolean(changing)}>Edit</button>
                <button type="button" className={styles.secondary} onClick={() => changePublication(item)} disabled={Boolean(changing)}>
                  {changing === item._id ? "Saving…" : item.published ? "Unpublish" : "Publish"}
                </button>
                <button type="button" className={styles.danger} onClick={() => setPendingDeletion(item)} disabled={Boolean(changing)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>No {config.plural.toLowerCase()} yet.</p>}
      {editor && (
        <ContentEditor
          resource={resource}
          item={editor.item}
          onClose={() => setEditor(null)}
          onSaved={(published) => {
            setEditor(null);
            items.refresh();
            notify(published ? `${config.subject} published.` : `${config.subject} saved as a draft.`);
          }}
        />
      )}
      {pendingDeletion && (
        <DeleteDialog title={`Delete ${config.subject.toLowerCase()}?`} onClose={() => setPendingDeletion(null)} onDelete={() => remove(pendingDeletion)}>
          Delete “{pendingDeletion.title}”?
        </DeleteDialog>
      )}
    </section>
  );
}

const competitionFields = [
  { key: "venue", label: "Venue", multiline: false },
  { key: "duration", label: "Duration", multiline: false },
  { key: "rules", label: "Rules", multiline: true },
  { key: "judgingCriteria", label: "Judging criteria", multiline: true },
  { key: "prizes", label: "Additional reward information", multiline: true },
] as const;

function ShowcaseEditor({ value, busy, onChange }: {
  value: ShowcaseSettings;
  busy: boolean;
  onChange: (value: ShowcaseSettings) => void;
}) {
  const total = value.criteria.reduce((sum, { weight }) => sum + weight, 0);

  function updateCriterion(index: number, patch: Partial<ShowcaseSettings["criteria"][number]>) {
    onChange({ ...value, criteria: value.criteria.map((criterion, position) =>
      position === index ? { ...criterion, ...patch } : criterion) });
  }

  return (
    <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="showcase-settings-title">
      <h2 id="showcase-settings-title">{events["agentic-ai"].title} settings</h2>
      <label className={styles.field}>
        <span>Project themes, one per line</span>
        <textarea rows={8} value={value.themes.join("\n")} onChange={(event) =>
          onChange({ ...value, themes: event.target.value.split("\n") })} disabled={busy} required />
      </label>
      <label className={styles.checkField}>
        <input type="checkbox" checked={value.themesConfirmed} onChange={(event) =>
          onChange({ ...value, themesConfirmed: event.target.checked })} disabled={busy} />
        <span>Mark project themes as confirmed</span>
      </label>
      <h3>Judging criteria</h3>
      {value.criteria.map(({ name, weight }, index) => (
        <div key={index} className={styles.formGrid}>
          <label className={styles.field}>
            <span>Criterion {index + 1}</span>
            <input value={name} maxLength={120} required onChange={(event) => updateCriterion(index, { name: event.target.value })} disabled={busy} />
          </label>
          <label className={styles.field}>
            <span>Weight (%)</span>
            <input type="number" min={1} max={100} value={weight || ""} required onChange={(event) =>
              updateCriterion(index, { weight: Number(event.target.value) })} disabled={busy} />
          </label>
          <div>
            <button type="button" className={styles.secondary} aria-label={`Remove criterion ${index + 1}`}
              disabled={busy || value.criteria.length === 1}
              onClick={() => onChange({ ...value, criteria: value.criteria.filter((_, position) => position !== index) })}>Remove</button>
          </div>
        </div>
      ))}
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={busy || value.criteria.length >= 20}
          onClick={() => onChange({ ...value, criteria: [...value.criteria, { name: "", weight: 0 }] })}>
          <Plus size={16} aria-hidden="true" /> Add criterion
        </button>
        <output aria-live="polite">Total weight {total}% / 100%</output>
      </div>
      <label className={styles.checkField}>
        <input type="checkbox" checked={value.criteriaConfirmed} onChange={(event) =>
          onChange({ ...value, criteriaConfirmed: event.target.checked })} disabled={busy} />
        <span>Mark judging criteria as confirmed</span>
      </label>
      <h3>Reward descriptions</h3>
      <div className={styles.formGrid}>
        {showcasePrizeTitles.map((title, index) => (
          <label key={title} className={styles.field}>
            <span>{title}</span>
            <textarea rows={2} maxLength={500} value={value.prizeDescriptions[index]} disabled={busy} onChange={(event) =>
              onChange({ ...value, prizeDescriptions: value.prizeDescriptions.map((description, position) =>
                position === index ? event.target.value : description) })} />
          </label>
        ))}
      </div>
    </section>
  );
}

function SettingsForm({ initial, notify }: { initial: SiteSettings; notify: (message: string) => void }) {
  const [values, setValues] = useState(initial);
  const [savedDeadlines, setSavedDeadlines] = useState<DeadlineSettings>(initial.deadlines);
  const [eventSlug, setEventSlug] = useState<EventSlug>("agentic-ai");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const competition = values.events[eventSlug];
  const competitionDates = values.eventDates.filter(isEventDate);
  const deadlinesChanged = deadlineFields.some(([key]) => values.deadlines[key] !== savedDeadlines[key]);

  function updateDeadline(key: keyof DeadlineSettings, value: string) {
    setValues((previous) => ({ ...previous, deadlines: { ...previous.deadlines, [key]: value } }));
  }

  function updateDate(index: number, value: string) {
    const eventDates: [string, string] = [...values.eventDates];
    eventDates[index] = value;
    setValues({ ...values, eventDates });
  }

  function updateCompetition(patch: Partial<CompetitionSettings>) {
    setValues((previous) => ({
      ...previous,
      events: {
        ...previous.events,
        [eventSlug]: { ...previous.events[eventSlug], ...patch },
      },
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deadlinesChanged && !window.confirm(
      "Save these deadline changes? The previous and new values, timestamp and your admin identity will be recorded in the audit history.",
    )) return;
    setBusy(true);
    setError("");
    notify("");
    try {
      const showcase = { ...values.showcase, themes: values.showcase.themes.map((theme) => theme.trim()).filter(Boolean) };
      const saved = await adminRequest<SiteSettings>("settings", { method: "PUT", body: JSON.stringify({ ...values, showcase }) });
      if (saved) {
        setValues(saved);
        setSavedDeadlines(saved.deadlines);
      }
      notify(deadlinesChanged ? "Event settings and deadlines saved." : "Event settings saved.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.stack} onSubmit={save}>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="festival-settings-title">
        <h2 id="festival-settings-title">Festival schedule</h2>
        <div className={styles.formGrid}>
          {values.eventDates.map((date, index) => (
            <label className={styles.field} key={index}>
              <span>Official date {index + 1}</span>
              <input type="date" value={date} required onChange={(event) => updateDate(index, event.target.value)} disabled={busy} />
            </label>
          ))}
          <label className={styles.field}>
            <span>Festival venue</span>
            <input value={values.venue} required onChange={(event) => setValues({ ...values, venue: event.target.value })} disabled={busy} />
          </label>
          <label className={styles.field}>
            <span>Registration deadline (IST)</span>
            <input type="datetime-local" value={values.registrationDeadline} onChange={(event) =>
              setValues({ ...values, registrationDeadline: event.target.value })} disabled={busy} />
          </label>
        </div>
        <label className={styles.field}>
          <span>Schedule notes, one item per line</span>
          <textarea rows={4} value={values.schedule} onChange={(event) => setValues({ ...values, schedule: event.target.value })} disabled={busy} />
        </label>
        <label className={styles.checkField}>
          <input type="checkbox" checked={values.schedulePublished} onChange={(event) =>
            setValues({ ...values, schedulePublished: event.target.checked })} disabled={busy} />
          <span>Publish competition dates, timings and schedule notes</span>
        </label>
      </section>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="competition-settings-title">
        <h2 id="competition-settings-title">Competition settings</h2>
        <label className={styles.field}>
          <span>Competition</span>
          <select value={eventSlug} onChange={(event) => setEventSlug(event.target.value as EventSlug)} disabled={busy}>
            {eventSlugs.map((slug) => <option key={slug} value={slug}>{events[slug].title}</option>)}
          </select>
        </label>
        <label className={`${styles.checkField} ${styles.openGate}`}>
          <input type="checkbox" checked={competition.registrationOpen} onChange={(event) => updateCompetition({ registrationOpen: event.target.checked })} disabled={busy} />
          <span>Open registration for {events[eventSlug].title}</span>
        </label>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>Competition date</span>
            <select value={competition.date} onChange={(event) => updateCompetition({ date: event.target.value })} disabled={busy}>
              <option value="">Awaiting assignment</option>
              {competition.date && !competitionDates.includes(competition.date) && (
                <option value={competition.date}>{competition.date} (reassign to an official date)</option>
              )}
              {[...new Set(competitionDates)].map((date) => <option key={date} value={date}>{eventDateParts(date).long}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>Start time (IST)</span>
            <input type="time" value={competition.startTime} onChange={(event) =>
              updateCompetition({ startTime: event.target.value })} disabled={busy} />
          </label>
          <label className={styles.field}>
            <span>End time (IST)</span>
            <input type="time" value={competition.endTime} onChange={(event) =>
              updateCompetition({ endTime: event.target.value })} disabled={busy} />
          </label>
          {competitionFields.filter(({ key }) => eventSlug !== "agentic-ai" || key !== "judgingCriteria").map(({ key, label, multiline }) => (
            <label className={`${styles.field} ${multiline ? styles.fullWidth : ""}`} key={key}>
              <span>{label}</span>
              {multiline ? (
                <textarea rows={3} value={competition[key]} onChange={(event) => updateCompetition({ [key]: event.target.value })} disabled={busy} />
              ) : (
                <input value={competition[key]} required={key === "venue"} onChange={(event) => updateCompetition({ [key]: event.target.value })} disabled={busy} />
              )}
            </label>
          ))}
        </div>
        {(competition.dates || competition.timing) && (
          <details>
            <summary>Previously entered schedule text</summary>
            <div className={styles.formGrid}>
              <label className={styles.field}><span>Previous dates</span>
                <input value={competition.dates} onChange={(event) => updateCompetition({ dates: event.target.value })} disabled={busy} />
              </label>
              <label className={styles.field}><span>Previous timing</span>
                <input value={competition.timing} onChange={(event) => updateCompetition({ timing: event.target.value })} disabled={busy} />
              </label>
            </div>
          </details>
        )}
      </section>
      <section className={`${styles.panel} ${styles.settingsPanel}`} aria-labelledby="deadline-settings-title">
        <h2 id="deadline-settings-title">Deadlines (IST)</h2>
        <p className={styles.muted}>
          All deadlines are interpreted in Indian Standard Time. Leave a field empty to use the default.
          Changing a deadline does not reopen cancelled registrations or expired applications.
        </p>
        <div className={styles.formGrid}>
          {deadlineFields.map(([key, label]) => (
            <label className={styles.field} key={key}>
              <span>{label}</span>
              <input type="datetime-local" value={values.deadlines[key]} onChange={(event) =>
                updateDeadline(key, event.target.value)} disabled={busy} />
            </label>
          ))}
        </div>
      </section>
      <ShowcaseEditor value={values.showcase} busy={busy} onChange={(showcase) => setValues({ ...values, showcase })} />
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save event settings"}</button></div>
    </form>
  );
}

export function SettingsManagement({ notify }: { notify: (message: string) => void }) {
  const settings = useAdminData<SiteSettings>("settings");
  if (!settings.data) return <DataState {...settings} />;
  return <SettingsForm initial={settings.data} notify={notify} />;
}

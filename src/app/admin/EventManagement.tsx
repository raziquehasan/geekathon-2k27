"use client";

import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { events, eventSlugs, type CompetitionSettings, type EventSlug, type SiteSettings } from "@/lib/events";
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
  { key: "dates", label: "Competition dates", multiline: false },
  { key: "timing", label: "Timing", multiline: false },
  { key: "venue", label: "Venue", multiline: false },
  { key: "duration", label: "Duration", multiline: false },
  { key: "rules", label: "Rules", multiline: true },
  { key: "judgingCriteria", label: "Judging criteria", multiline: true },
  { key: "prizes", label: "Prize information", multiline: true },
] as const;

function SettingsForm({ initial, notify }: { initial: SiteSettings; notify: (message: string) => void }) {
  const [values, setValues] = useState(initial);
  const [eventSlug, setEventSlug] = useState<EventSlug>("agentic-ai");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const competition = values.events[eventSlug];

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
    setBusy(true);
    setError("");
    notify("");
    try {
      const saved = await adminRequest<SiteSettings>("settings", { method: "PUT", body: JSON.stringify(values) });
      if (saved) setValues(saved);
      notify("Event settings saved.");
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
          <label className={styles.field}>
            <span>Event dates</span>
            <input value={values.dates} required onChange={(event) => setValues({ ...values, dates: event.target.value })} disabled={busy} />
          </label>
          <label className={styles.checkField}>
            <input type="checkbox" checked={values.datesConfirmed} onChange={(event) => setValues({ ...values, datesConfirmed: event.target.checked })} disabled={busy} />
            <span>Dates are officially confirmed</span>
          </label>
        </div>
        <label className={styles.field}>
          <span>Public schedule</span>
          <textarea rows={4} value={values.schedule} onChange={(event) => setValues({ ...values, schedule: event.target.value })} disabled={busy} />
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
          {competitionFields.map(({ key, label, multiline }) => (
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
      </section>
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

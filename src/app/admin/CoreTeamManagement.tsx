"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { memberInitials, type CoreTeamMember } from "@/lib/core-team";
import { adminRequest, errorMessage, useAdminData } from "./admin-data";
import { DataState, DeleteDialog, Modal } from "./AdminUi";
import styles from "./admin.module.css";

type MemberInput = {
  fullName: string;
  batch: string;
  role: string;
  photoUrl: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  displayOrder: number;
  isVisible: boolean;
};

function MemberEditor({ item, nextOrder, onClose, onSaved }: {
  item: CoreTeamMember | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    const payload: MemberInput = {
      fullName: text("fullName"),
      batch: text("batch"),
      role: text("role"),
      photoUrl: text("photoUrl") || null,
      linkedinUrl: text("linkedinUrl") || null,
      githubUrl: text("githubUrl") || null,
      displayOrder: Number(fields.get("displayOrder")),
      isVisible: fields.get("isVisible") === "on",
    };

    setBusy(true);
    setError("");
    try {
      await adminRequest(item ? `core-team/${item._id}` : "core-team", {
        method: item ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      onSaved(item ? "Core team member updated." : "Core team member added.");
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${item ? "Edit" : "Add"} core team member`} onClose={onClose} busy={busy}>
      <form className={styles.stack} onSubmit={save}>
        <div className={styles.formGrid}>
          <label className={`${styles.field} ${styles.fullWidth}`}>
            <span>Full name</span>
            <input name="fullName" required maxLength={120} defaultValue={item?.fullName ?? ""} />
          </label>
          <label className={styles.field}>
            <span>Batch</span>
            <input name="batch" required maxLength={40} placeholder="2025" defaultValue={item?.batch ?? ""} />
          </label>
          <label className={`${styles.field} ${styles.fullWidth}`}>
            <span>Role</span>
            <input name="role" required maxLength={120} defaultValue={item?.role ?? ""} />
          </label>
          <label className={`${styles.field} ${styles.fullWidth}`}>
            <span>Profile photo URL</span>
            <input name="photoUrl" maxLength={2048} placeholder="/images/team/member.jpg or https://…" defaultValue={item?.photoUrl ?? ""} />
          </label>
          <label className={`${styles.field} ${styles.fullWidth}`}>
            <span>LinkedIn URL</span>
            <input name="linkedinUrl" type="url" maxLength={2048} placeholder="https://www.linkedin.com/in/…" defaultValue={item?.linkedinUrl ?? ""} />
          </label>
          <label className={`${styles.field} ${styles.fullWidth}`}>
            <span>GitHub URL</span>
            <input name="githubUrl" type="url" maxLength={2048} placeholder="https://github.com/…" defaultValue={item?.githubUrl ?? ""} />
          </label>
          <label className={styles.field}>
            <span>Display order</span>
            <input name="displayOrder" type="number" min="0" max="9999" step="1" required defaultValue={item?.displayOrder ?? nextOrder} />
          </label>
          <label className={styles.checkField}>
            <input name="isVisible" type="checkbox" defaultChecked={item?.isVisible ?? true} />
            <span>Visible on the public website</span>
          </label>
        </div>
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save member"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function CoreTeamManagement({ notify }: { notify: (message: string) => void }) {
  const members = useAdminData<CoreTeamMember[]>("core-team");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<{ item: CoreTeamMember | null } | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<CoreTeamMember | null>(null);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  const data = members.data ?? [];
  const term = query.trim().toLowerCase();
  const filtered = term ? data.filter((member) => member.fullName.toLowerCase().includes(term)) : data;
  const visibleCount = data.filter((member) => member.isVisible).length;
  const hiddenCount = data.length - visibleCount;
  const nextOrder = data.length ? Math.max(...data.map((member) => member.displayOrder)) + 1 : 1;

  async function move(member: CoreTeamMember, direction: -1 | 1) {
    const from = data.findIndex((item) => item._id === member._id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= data.length) return;
    const reordered = [...data];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    const updates = reordered.flatMap((item, index) => (
      item.displayOrder === index + 1
        ? []
        : [adminRequest(`core-team/${item._id}`, {
            method: "PATCH",
            body: JSON.stringify({ displayOrder: index + 1 }),
          })]
    ));

    setBusyAction(`${member._id}:order`);
    setError("");
    try {
      await Promise.all(updates);
      members.refresh();
      notify("Display order updated.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusyAction("");
    }
  }

  async function toggleVisibility(member: CoreTeamMember) {
    setBusyAction(`${member._id}:visibility`);
    setError("");
    try {
      await adminRequest(`core-team/${member._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isVisible: !member.isVisible }),
      });
      members.refresh();
      notify(member.isVisible ? "Member hidden from the public website." : "Member published to the public website.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusyAction("");
    }
  }

  async function remove(member: CoreTeamMember) {
    await adminRequest(`core-team/${member._id}`, { method: "DELETE" });
    setPendingDeletion(null);
    members.refresh();
    notify("Core team member deleted.");
  }

  return (
    <div className={styles.stack}>
      {members.data && (
        <section className={styles.metrics} aria-label="Core team totals">
          <article className={styles.metric}>
            <Users size={19} aria-hidden="true" />
            <p>Total members</p>
            <strong>{data.length.toLocaleString("en-IN")}</strong>
          </article>
          <article className={styles.metric}>
            <Eye size={19} aria-hidden="true" />
            <p>Visible members</p>
            <strong>{visibleCount.toLocaleString("en-IN")}</strong>
          </article>
          <article className={styles.metric}>
            <EyeOff size={19} aria-hidden="true" />
            <p>Hidden members</p>
            <strong>{hiddenCount.toLocaleString("en-IN")}</strong>
          </article>
        </section>
      )}

      <section className={`${styles.panel} ${styles.filters}`} aria-label="Search core team members">
        <label className={`${styles.field} ${styles.searchField}`}>
          <span>Search by name</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search core team members" />
        </label>
        <div className={styles.filterActions}>
          <span className={styles.muted}>{filtered.length} of {data.length} shown</span>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="core-team-admin-title">
        <div className={styles.panelHeading}>
          <div>
            <h2 id="core-team-admin-title">Member directory</h2>
            {members.data && <p className={styles.muted}>{data.length} total · {visibleCount} visible · {hiddenCount} hidden</p>}
          </div>
          <button type="button" className={styles.primary} onClick={() => { setError(""); setEditor({ item: null }); }}>
            <Plus size={16} aria-hidden="true" /> Add member
          </button>
        </div>
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        {!members.data ? <DataState {...members} /> : filtered.length ? (
          <ul className={styles.contentList}>
            {filtered.map((member) => {
              const orderIndex = data.findIndex((item) => item._id === member._id);
              const busy = Boolean(busyAction);
              return (
                <li key={member._id}>
                  <div className={styles.teamMemberMain}>
                    <span className={styles.memberAvatar} aria-hidden="true">{memberInitials(member.fullName)}</span>
                    <div>
                      <strong>{member.fullName}</strong>
                      <small>{member.role} · Batch {member.batch}</small>
                      <div className={styles.memberBadges}>
                        <span className={styles.badge} data-visible={member.isVisible}>{member.isVisible ? "Visible" : "Hidden"}</span>
                        <span className={styles.badge}>Order {member.displayOrder}</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.contentActions}>
                    <button type="button" className={styles.secondary} onClick={() => move(member, -1)} disabled={busy || orderIndex <= 0}>
                      <ArrowUp size={15} aria-hidden="true" /> Up
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => move(member, 1)} disabled={busy || orderIndex < 0 || orderIndex >= data.length - 1}>
                      <ArrowDown size={15} aria-hidden="true" /> Down
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => toggleVisibility(member)} disabled={busy}>
                      {member.isVisible ? "Hide" : "Show"}
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => { setError(""); setEditor({ item: member }); }} disabled={busy}>Edit</button>
                    <button type="button" className={styles.danger} onClick={() => setPendingDeletion(member)} disabled={busy}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.empty}>{term ? "No core team members match your search." : "No core team members yet."}</p>
        )}
      </section>

      {editor && (
        <MemberEditor
          item={editor.item}
          nextOrder={nextOrder}
          onClose={() => setEditor(null)}
          onSaved={(message) => {
            setEditor(null);
            members.refresh();
            notify(message);
          }}
        />
      )}
      {pendingDeletion && (
        <DeleteDialog title="Delete core team member?" onClose={() => setPendingDeletion(null)} onDelete={() => remove(pendingDeletion)}>
          Delete “{pendingDeletion.fullName}” from the core team? This removes the public profile.
        </DeleteDialog>
      )}
    </div>
  );
}

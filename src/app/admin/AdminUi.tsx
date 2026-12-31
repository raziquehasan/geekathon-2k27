"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { errorMessage } from "./admin-data";
import styles from "./admin.module.css";

export function DataState({ loading, error, refresh }: { loading: boolean; error?: string; refresh: () => void }) {
  if (loading) return <p className={styles.empty} role="status">Loading…</p>;
  return (
    <div className={styles.empty}>
      <p className={styles.errorText} role="alert">{error || "Data is unavailable."}</p>
      <button type="button" className={styles.secondary} onClick={refresh}>Try again</button>
    </div>
  );
}

export function Modal({ title, onClose, children, busy = false }: {
  title: string; onClose: () => void; children: ReactNode; busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      className={styles.modal}
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className={styles.modalHeader}>
        <h2 id={titleId}>{title}</h2>
        <button type="button" className={styles.iconButton} aria-label="Close dialog" onClick={onClose} disabled={busy}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.modalBody}>{children}</div>
    </dialog>
  );
}

export function DeleteDialog({ title, children, onClose, onDelete }: {
  title: string; children: ReactNode; onClose: () => void; onDelete: () => Promise<void>;
}) {
  return <ConfirmDialog title={title} action="Delete" busyLabel="Deleting…" onClose={onClose} onConfirm={onDelete}>{children}</ConfirmDialog>;
}

export function ConfirmDialog({ title, action, busyLabel = "Applying…", children, onClose, onConfirm }: {
  title: string; action: string; busyLabel?: string; children: ReactNode; onClose: () => void; onConfirm: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <p>{children}</p>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className={styles.danger} onClick={confirm} disabled={busy}>{busy ? busyLabel : action}</button>
      </div>
    </Modal>
  );
}

"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { adminRequest, errorMessage } from "./admin-data";
import styles from "./admin.module.css";

export default function AdminLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await adminRequest("login", {
        method: "POST",
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      router.refresh();
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }

  return (
    <main className={styles.loginScene}>
      <section className={styles.loginCard} aria-labelledby="admin-login-title">
        <div className={styles.brand}>
          <Image className={styles.brandMark} src="/images/macet-logo.png" alt="MACET" width={44} height={44} />
          <strong>GEEKATHON <span>2K27</span></strong>
        </div>
        <h1 id="admin-login-title">Organizer login</h1>
        <form className={styles.loginForm} onSubmit={signIn}>
          <label className={styles.field}>
            <span>Email</span>
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className={styles.field}>
            <span>Password</span>
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <p className={styles.errorText} role="alert">{error}</p>}
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? "Signing in…" : "Login"} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
      </section>
    </main>
  );
}

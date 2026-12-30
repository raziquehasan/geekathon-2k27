import type { Metadata } from "next";
import { Suspense } from "react";
import { getAdminSession } from "@/lib/auth";
import AdminDashboard from "./AdminDashboard";
import AdminLogin from "./AdminLogin";
import styles from "./admin.module.css";

export const metadata: Metadata = {
  title: "Administration",
  description: "Organizer access for Geekathon 2K27.",
  robots: { index: false, follow: false },
};

async function AdminEntry() {
  return (await getAdminSession()) ? <AdminDashboard /> : <AdminLogin />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <main className={styles.loginScene}>
          <p className={styles.muted} role="status">Loading organizer access…</p>
        </main>
      }
    >
      <AdminEntry />
    </Suspense>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Megaphone } from "lucide-react";
import { PageIntro } from "@/app/components/EventPresentation";
import { LoadingPanel } from "@/app/components/PublicStates";
import { PublishedDate } from "@/app/components/PublishedDate";
import styles from "@/app/components/publicUpdates.module.css";
import { getPublishedAnnouncements } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Announcements",
  description: "Official updates about Geekathon 2K27, published by Geeky MACET.",
};

async function PublishedAnnouncements() {
  const announcements = await getPublishedAnnouncements().catch(() => null);
  if (!announcements) return <p className="notice" role="status">Announcements could not be loaded. Please try again shortly.</p>;
  if (!announcements.length) {
    return (
      <div className={styles.empty}>
        <Megaphone size={30} aria-hidden="true" />
        <h2 className={styles.title}>No announcements yet</h2>
        <p className={styles.copy}>Official updates from Geeky MACET will appear here.</p>
        <Link className="text-link" href="/schedule">View the event schedule <ArrowRight size={16} /></Link>
      </div>
    );
  }

  return (
    <div className={styles.feed}>
      {announcements.map((announcement) => (
        <article className={styles.entry} key={announcement._id}>
          <div className={styles.meta}>
            <span className={styles.kicker}><Megaphone size={15} aria-hidden="true" /> Geeky MACET</span>
            <PublishedDate value={announcement.updatedAt} />
          </div>
          <h2 className={styles.title}>{announcement.title}</h2>
          <p className={styles.copy}>{announcement.body}</p>
        </article>
      ))}
    </div>
  );
}

export default function AnnouncementsPage() {
  return (
    <>
      <PageIntro label="Geeky MACET" title="Announcements" description="Official updates from the Geekathon 2K27 organizers." />
      <section className="shell-width page-gutter" aria-label="Published announcements">
        <Suspense fallback={<LoadingPanel label="Loading announcements…" />}><PublishedAnnouncements /></Suspense>
      </section>
    </>
  );
}

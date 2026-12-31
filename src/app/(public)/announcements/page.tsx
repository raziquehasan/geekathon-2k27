import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Megaphone } from "lucide-react";
import { eventHref, PageIntro } from "@/app/components/EventPresentation";
import { LoadingPanel } from "@/app/components/PublicStates";
import { PublishedDate } from "@/app/components/PublishedDate";
import { readPublicSettings } from "@/app/components/PublicContent";
import styles from "@/app/components/publicUpdates.module.css";
import { getPublishedAnnouncements } from "@/lib/public-data";
import { eventMetadata } from "@/lib/event-metadata";
import { competitionNames, defaultSettings, eventDatesAnnouncement, events, eventSlugs, type SiteSettings } from "@/lib/events";

export const generateMetadata = eventMetadata("Announcements", `Official updates for ${competitionNames}`, "/announcements");

function CompetitionAnnouncement() {
  return (
    <article className={styles.entry}>
      <div className={styles.meta}><span className={styles.kicker}><Megaphone size={15} aria-hidden="true" /> Geeky MACET</span></div>
      <h2 className={styles.title}>Official competition names</h2>
      <ul className={styles.copy}>
        {eventSlugs.map((slug) => (
          <li key={slug}><Link className="text-link" href={eventHref(slug)}>{events[slug].title}</Link> · {events[slug].subtitle}</li>
        ))}
      </ul>
    </article>
  );
}

function DateAnnouncement({ settings }: { settings: SiteSettings }) {
  return (
    <article className={styles.entry}>
      <div className={styles.meta}><span className={styles.kicker}><Megaphone size={15} aria-hidden="true" /> Geeky MACET</span></div>
      <h2 className={styles.title}>{eventDatesAnnouncement(settings.eventDates)}</h2>
      <p className={styles.copy}>{settings.venue}</p>
      <Link className="text-link" href="/schedule">View the event schedule <ArrowRight size={16} aria-hidden="true" /></Link>
    </article>
  );
}

async function LiveDateAnnouncement() {
  const { settings } = await readPublicSettings();
  return <DateAnnouncement settings={settings} />;
}

async function PublishedAnnouncements() {
  const announcements = await getPublishedAnnouncements().catch(() => null);
  if (!announcements) return <p className="notice" role="status">Announcements could not be loaded. Please try again shortly.</p>;
  if (!announcements.length) return null;

  return (
    <>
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
    </>
  );
}

export default function AnnouncementsPage() {
  return (
    <>
      <PageIntro label="Geeky MACET" title="Announcements" description="Official updates from the Geekathon 2K27 organizers." />
      <section className="shell-width page-gutter" aria-label="Published announcements">
        <div className={styles.feed}>
          <Suspense fallback={<DateAnnouncement settings={defaultSettings} />}><LiveDateAnnouncement /></Suspense>
          <CompetitionAnnouncement />
          <Suspense fallback={<LoadingPanel label="Loading announcements…" />}><PublishedAnnouncements /></Suspense>
        </div>
      </section>
    </>
  );
}

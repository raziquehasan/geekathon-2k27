import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, CalendarDays, CircleCheck, Clock3, MapPin } from "lucide-react";
import { eventHref, eventTheme } from "@/app/components/EventPresentation";
import { HomeReveal } from "@/app/components/HomeReveal";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { eventDateParts, formatEventDates } from "@/lib/event-dates";
import { eventMetadata } from "@/lib/event-metadata";
import { defaultSettings, events, eventSlugs, formatCompetitionTime, updateCompetitionTitle, type EventSlug, type SiteSettings } from "@/lib/events";
import styles from "./schedule.module.css";

export const generateMetadata = eventMetadata("Schedule", "See the two official event days, competition timings, and schedule updates.", "/schedule");

function CompetitionSlot({ slug, settings, assigned }: { slug: EventSlug; settings: SiteSettings; assigned: boolean }) {
  const { icon: Icon, tone } = eventTheme[slug];
  const competition = settings.events[slug];
  const timing = settings.schedulePublished ? formatCompetitionTime(competition) : "";

  return (
    <li className={styles.competitionSlot} data-tone={tone}>
      <span className={styles.competitionIcon}><Icon size={19} aria-hidden="true" /></span>
      <div>
        <h3><Link href={eventHref(slug)}>{events[slug].title}<ArrowUpRight size={14} aria-hidden="true" /></Link></h3>
        <p className={styles.slotSubtitle}>{events[slug].subtitle}</p>
        <ul className={styles.slotFacts}>
          {!assigned && <li><CalendarDays size={15} aria-hidden="true" />Competition date pending</li>}
          {(assigned || timing) && <li><Clock3 size={15} aria-hidden="true" />{timing || "Timing pending"}</li>}
          {assigned && <li><MapPin size={15} aria-hidden="true" />{competition.venue || settings.venue}</li>}
          {slug === "agentic-ai" && competition.duration && <li><Clock3 size={15} aria-hidden="true" />{competition.duration}</li>}
        </ul>
      </div>
    </li>
  );
}

function ScheduleContent({ settings, available }: { settings: SiteSettings; available: boolean }) {
  const unassigned = eventSlugs.filter((slug) => !settings.schedulePublished || !settings.eventDates.includes(settings.events[slug].date));

  return (
    <>
      <header className={styles.intro}>
        <div className="shell-width">
          <p className="eyebrow">Geekathon 2K27</p>
          <h1 className="page-title">Official event schedule</h1>
          <ul className={styles.introFacts}>
            <li><CalendarDays size={18} aria-hidden="true" />{formatEventDates(settings.eventDates)}</li>
            <li><MapPin size={18} aria-hidden="true" />{settings.venue}</li>
          </ul>
        </div>
      </header>
      <div className="shell-width page-gutter">
        {!available && <SettingsUnavailable />}
        <HomeReveal>
          <ol className={styles.days} aria-label="Event days">
            {settings.eventDates.map((date, index) => {
              const calendar = eventDateParts(date);
              const assigned = settings.schedulePublished ? eventSlugs.filter((slug) => settings.events[slug].date === date) : [];

              return (
                <li className={styles.day} data-tone={index === 0 ? "cyan" : "emerald"} key={date}>
                  <div className={styles.dayMarker}><CalendarDays size={17} aria-hidden="true" />Day 0{index + 1}</div>
                  <article className={styles.dayCard} aria-labelledby={`schedule-${date}`}>
                    <div className={styles.dayHeader}>
                      <span className={styles.dayNumber} aria-hidden="true">{calendar.day}</span>
                      <div>
                        <h2 id={`schedule-${date}`}><time dateTime={date}>{calendar.long}</time></h2>
                        <p className={styles.venue}><MapPin size={16} aria-hidden="true" />{settings.venue}</p>
                      </div>
                    </div>
                    <p className={styles.dayStatus}><CircleCheck size={15} aria-hidden="true" />Event date confirmed</p>
                    {assigned.length ? (
                      <ul className={styles.daySlots} aria-label="Scheduled competitions">
                        {assigned.map((slug) => <CompetitionSlot key={slug} slug={slug} settings={settings} assigned />)}
                      </ul>
                    ) : <p className={styles.dayPending}>Competition details pending.</p>}
                  </article>
                </li>
              );
            })}
          </ol>
        </HomeReveal>
        {unassigned.length > 0 && (
          <HomeReveal>
            <section className={styles.competitions} aria-labelledby="pending-competitions">
              <h2 id="pending-competitions">Competitions awaiting a date</h2>
              <p>Detailed competition schedule will be announced soon.</p>
              <ul className={styles.competitionGrid}>
                {unassigned.map((slug) => <CompetitionSlot key={slug} slug={slug} settings={settings} assigned={false} />)}
              </ul>
            </section>
          </HomeReveal>
        )}
        {settings.schedulePublished && settings.schedule.trim() && (
          <section className={styles.notes} aria-labelledby="schedule-notes">
            <h2 id="schedule-notes">Schedule notes</h2>
            <p className="detail-lines">{updateCompetitionTitle(settings.schedule)}</p>
          </section>
        )}
      </div>
    </>
  );
}

async function LiveSchedule() {
  const { settings, available } = await readPublicSettings();
  return <ScheduleContent settings={settings} available={available} />;
}

export default function SchedulePage() {
  return (
    <Suspense fallback={<ScheduleContent settings={defaultSettings} available />}>
      <LiveSchedule />
    </Suspense>
  );
}

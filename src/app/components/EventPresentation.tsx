import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, Code2, Cpu, MapPin, Mic, Network, UserRound, Users } from "lucide-react";
import { defaultSettings, events, eventSlugs, registrationHref, updateCompetitionTitle, type EventSlug } from "@/lib/events";
import CompetitionArt from "./CompetitionArt";

export const eventTheme = {
  "agentic-ai": { icon: Network, tone: "emerald" },
  "dsa-challenge": { icon: Code2, tone: "cyan" },
  "english-speaking": { icon: Mic, tone: "violet" },
} satisfies Record<EventSlug, { icon: typeof Mic; tone: string }>;

export function eventHref(slug: EventSlug) {
  return `/events/${slug}`;
}

export function PageIntro({ label, title, description }: { label: string; title: string; description: string }) {
  return (
    <header className="page-intro">
      <div className="shell-width">
        <p className="eyebrow">{label}</p>
        <h1 className="page-title">{title}</h1>
        <p className="section-copy">{description}</p>
      </div>
    </header>
  );
}

export function SectionHeading({ label, title, children }: { label?: string; title: string; children?: ReactNode }) {
  return (
    <div className="section-heading">
      <div>
        {label && <p className="eyebrow">{label}</p>}
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function RegistrationStatus({ open }: { open: boolean }) {
  return <span className={`registration-status${open ? " is-available" : ""}`}>{open ? "Registration open" : "Registration closed"}</span>;
}

export function EventGrid({ settings }: { settings: typeof defaultSettings }) {
  return (
    <div className="event-grid">
      {eventSlugs.map((slug) => {
        const event = events[slug];
        const current = settings.events[slug];
        const { icon: Icon, tone } = eventTheme[slug];
        const FormatIcon = slug === "agentic-ai" ? Users : UserRound;

        return (
          <article key={slug} className={`event-card tone-${tone}`}>
            <div className="event-visual">
              <CompetitionArt slug={slug} />
              <span className="event-icon"><Icon aria-hidden="true" size={20} strokeWidth={1.65} /></span>
              <RegistrationStatus open={current.registrationOpen} />
            </div>
            <div className="event-card-body">
              <h3><Link href={eventHref(slug)}>{event.title}</Link></h3>
              <p>{event.description}</p>
              <ul className="event-facts">
                <li><FormatIcon size={16} aria-hidden="true" />{event.format}</li>
                <li><MapPin size={16} aria-hidden="true" />{current.venue}</li>
                {slug === "agentic-ai" && <li><Cpu size={16} aria-hidden="true" />Working MVP expected</li>}
              </ul>
              <div className="event-actions">
                <Link href={eventHref(slug)} className="text-link">View details <ArrowRight size={15} /></Link>
                {current.registrationOpen ? (
                  <Link href={registrationHref(slug)} className="small-button" aria-label={`Register for ${event.title}`}>
                    Register <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ) : (
                  <button className="small-button" type="button" disabled>Register</button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function EventTimeline({ settings }: { settings: typeof defaultSettings }) {
  const schedule = settings.schedule.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const eventSlots = eventSlugs.filter((slug) => settings.events[slug].dates || settings.events[slug].timing);

  return (
    <ol className="timeline">
      <li className="timeline-item">
        <span className="timeline-dot"><CalendarDays size={16} aria-hidden="true" /></span>
        <div><p className="eyebrow">{settings.datesConfirmed ? "Event dates" : "Proposed event dates"}</p><h3>{settings.dates}</h3><p>Maulana Azad College of Engineering &amp; Technology, Patna</p></div>
      </li>
      {schedule.map((line, index) =>
        <li className="timeline-item" key={index}><span className="timeline-dot" aria-hidden="true" /><div><p className="timeline-entry">{updateCompetitionTitle(line)}</p></div></li>
      )}
      {eventSlots.map((slug) => {
        const { dates, timing, venue } = settings.events[slug];
        return (
          <li className="timeline-item" key={slug}>
            <span className="timeline-dot" aria-hidden="true" />
            <div><h3>{events[slug].title}</h3><p>{[dates, timing, venue].filter(Boolean).join(" · ")}</p></div>
          </li>
        );
      })}
      {!schedule.length && !eventSlots.length && (
        <li className="timeline-item">
          <span className="timeline-dot" aria-hidden="true" />
          <div><h3>Detailed schedule to be announced</h3><p>Check back for competition dates, start times, and venue updates.</p></div>
        </li>
      )}
    </ol>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, Code2, Cpu, Lightbulb, MapPin, Mic, Sparkles, UserRound, Users } from "lucide-react";
import { formatEventDates } from "@/lib/event-dates";
import { events, eventSlugs, registrationHref, type EventSlug, type SiteSettings } from "@/lib/events";
import CompetitionArt from "./CompetitionArt";
import { HomeReveal } from "./HomeReveal";

export const eventTheme = {
  "agentic-ai": { icon: Lightbulb, tone: "violet" },
  "dsa-challenge": { icon: Code2, tone: "cyan" },
  "english-speaking": { icon: Mic, tone: "emerald" },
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

export function EventGrid({ settings }: { settings: SiteSettings }) {
  return (
    <HomeReveal className="event-grid">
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
              <div className="event-card-heading">
                <h3><Link href={eventHref(slug)}>{event.title}</Link></h3>
                <h4>{event.subtitle}</h4>
              </div>
              <p className="event-tagline">{event.tagline}</p>
              <ul className="event-facts">
                <li><CalendarDays size={16} aria-hidden="true" />{formatEventDates(settings.eventDates)}</li>
                <li><FormatIcon size={16} aria-hidden="true" />{event.format}</li>
                <li><MapPin size={16} aria-hidden="true" />{current.venue}</li>
              </ul>
              {slug === "agentic-ai" && (
                <ul className="event-qualifiers">
                  <li><Cpu size={14} aria-hidden="true" />Working MVP required</li>
                  <li><Sparkles size={14} aria-hidden="true" />AI optional</li>
                </ul>
              )}
              <div className="event-actions">
                <Link href={eventHref(slug)} className="text-link" aria-label={`View details for ${event.title}`}>
                  View details <ArrowRight size={15} aria-hidden="true" />
                </Link>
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
    </HomeReveal>
  );
}

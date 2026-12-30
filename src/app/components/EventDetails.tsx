import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, LockKeyhole, MapPin, Users } from "lucide-react";
import { events, registrationHref, updateCompetitionTitle, type EventSlug } from "@/lib/events";
import { eventTheme, RegistrationStatus } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import LegacyRegistrationLink from "@/app/components/LegacyRegistrationLink";
import CompetitionArt from "@/app/components/CompetitionArt";

export function EventIntro({ slug }: { slug: EventSlug }) {
  const event = events[slug];
  const { icon: Icon, tone } = eventTheme[slug];

  return (
    <header className={`page-intro event-intro tone-${tone}`}>
      <div className="shell-width">
        <Link className="text-link back-link" href="/events"><ArrowLeft size={17} /> All events</Link>
        <div className="event-title-row">
          <span className="event-icon"><Icon size={29} aria-hidden="true" strokeWidth={1.65} /></span>
          <h1 className="page-title">{event.title}</h1>
        </div>
        <p className="section-copy">{event.description}</p>
      </div>
      <CompetitionArt slug={slug} />
    </header>
  );
}

export default async function EventDetails({ slug }: { slug: EventSlug }) {
  const { settings, available } = await readPublicSettings();
  const event = events[slug];
  const details = settings.events[slug];
  const ai = slug === "agentic-ai";
  const guide = [
    { title: "Rules", body: details.rules || "Detailed rules will be announced after confirmation." },
    { title: "Duration", body: details.duration || "The competition duration will be announced later." },
    { title: "Judging criteria", body: details.judgingCriteria || "The judging criteria will be announced later." },
    ...(ai || details.prizes ? [{ title: "Prizes and recognition", body: details.prizes || "Prize information will be announced later." }] : []),
  ];
  const isOpen = available && details.registrationOpen;

  return (
    <div className="shell-width page-gutter">
      {!available && <SettingsUnavailable />}
      <div className="event-detail-layout">
        <section aria-labelledby="event-guide-title">
          <ul className="event-detail-facts">
            <li><Users size={19} aria-hidden="true" /><div><small>Participation</small><strong>{event.format}</strong></div></li>
            <li><MapPin size={19} aria-hidden="true" /><div><small>Venue</small><strong>{details.venue}</strong></div></li>
            <li><CalendarDays size={19} aria-hidden="true" /><div><small>{settings.datesConfirmed ? "Event dates" : "Proposed dates"}</small><strong>{details.dates || settings.dates}{details.timing ? ` · ${details.timing}` : ""}</strong></div></li>
          </ul>
          <h2 id="event-guide-title">Competition guide</h2>
          {ai && <p className="section-copy">Each participant can join one Agentic AI team.</p>}
          {slug === "english-speaking" && <p className="section-copy">Speaking topics will be announced by the organizers.</p>}
          <dl className="guide-list">
            {guide.map(({ title, body }) => <div key={title}><dt>{title}</dt><dd className="detail-lines">{updateCompetitionTitle(body)}</dd></div>)}
            {ai && (
              <div><dt>Problem statements</dt><dd><Link className="text-link" href="/problem-statements">Check for published problem statements <ArrowRight size={16} /></Link></dd></div>
            )}
          </dl>
        </section>

        <section id="registration" className="registration-panel" aria-labelledby="registration-title">
          <LegacyRegistrationLink href={registrationHref(slug)} />
          <RegistrationStatus open={isOpen} />
          <h2 id="registration-title">Register for this event</h2>
          {isOpen ? <Link className="button" href={registrationHref(slug)}>Register <ArrowRight size={16} aria-hidden="true" /></Link> : (
            <div className="closed-registration">
              <LockKeyhole size={24} aria-hidden="true" />
              <p>{available ? "Registration is currently closed. Check back for updates from Geeky MACET." : "Registration availability could not be checked. Please try again shortly."}</p>
              <Link className="text-link" href={registrationHref(slug)}>View registration options <ArrowRight size={16} /></Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

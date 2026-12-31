import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ExternalLink, MapPin } from "lucide-react";
import { PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings } from "@/app/components/PublicContent";
import { formatEventDates } from "@/lib/event-dates";
import { eventMetadata } from "@/lib/event-metadata";
import { defaultSettings, events, type SiteSettings } from "@/lib/events";

export const generateMetadata = eventMetadata("About", "Meet Geeky MACET and learn what students will do at Geekathon 2K27.", "/about");

function EventDates({ settings }: { settings: SiteSettings }) {
  return <p>Geekathon 2K27 takes place on <strong>{formatEventDates(settings.eventDates)}</strong> at {settings.venue}.</p>;
}

async function LiveEventDates() {
  const { settings } = await readPublicSettings();
  return <EventDates settings={settings} />;
}

export default function AboutPage() {
  return (
    <>
      <PageIntro label="Organized by Geeky MACET" title="About Geekathon 2K27"
        description="A college event for students to build, solve, and speak at Maulana Azad College of Engineering & Technology in Patna." />
      <div className="shell-width page-gutter about-layout">
        <div className="about-copy">
          <section>
            <h2>Confirmed dates and venue</h2>
            <Suspense fallback={<EventDates settings={defaultSettings} />}><LiveEventDates /></Suspense>
          </section>
          <section>
            <h2>What you’ll do</h2>
            <ul>
              <li><strong>{events["agentic-ai"].title}</strong> {events["agentic-ai"].description}</li>
              <li><strong>{events["dsa-challenge"].title}</strong> {events["dsa-challenge"].description}</li>
              <li><strong>{events["english-speaking"].title}</strong> {events["english-speaking"].description}</li>
            </ul>
          </section>
          <section>
            <h2>Meet Geeky MACET</h2>
            <p>Geeky MACET organizes Geekathon 2K27 to give students a place to apply classroom learning, collaborate with peers, and present their work.</p>
          </section>
          <Link href="/events" className="button">Explore the events <ArrowRight size={17} /></Link>
        </div>
        <aside className="college-panel">
          <Image src="/images/macet-logo.png" alt="MACET logo" width={70} height={70} unoptimized />
          <p className="eyebrow">Host institution</p>
          <h2>Maulana Azad College of Engineering &amp; Technology</h2>
          <p><MapPin size={17} aria-hidden="true" />Gorhna, Neora, Patna, Bihar – 801113</p>
          <a className="text-link" href="http://www.macet.net.in" target="_blank" rel="noopener noreferrer">College website <ExternalLink size={16} /></a>
        </aside>
      </div>
    </>
  );
}

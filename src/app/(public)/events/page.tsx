import { Suspense } from "react";
import { EventGrid, PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { defaultSettings } from "@/lib/events";
import { eventMetadata } from "@/lib/event-metadata";

export const generateMetadata = eventMetadata("Events", "Explore the Project Showcase, DSA Coding Challenge, and Public Speaking Competition.", "/events");

async function CompetitionList() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventGrid settings={settings} /></>;
}

export default function EventsPage() {
  return (
    <>
      <PageIntro label="Competitions" title="Choose your battle"
        description="Demonstrate a working prototype, solve algorithmic problems, or deliver a speech. Explore the format and venue for each competition." />
      <section className="shell-width page-gutter" aria-label="Competitions">
        <Suspense fallback={<EventGrid settings={defaultSettings} />}><CompetitionList /></Suspense>
      </section>
    </>
  );
}

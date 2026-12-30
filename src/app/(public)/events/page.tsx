import { Suspense } from "react";
import type { Metadata } from "next";
import { EventGrid, PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { defaultSettings } from "@/lib/events";

export const metadata: Metadata = {
  title: "Events",
  description: "Explore the Agentic AI Project Showcase, DSA Coding Challenge, and English Speaking Competition.",
};

async function CompetitionList() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventGrid settings={settings} /></>;
}

export default function EventsPage() {
  return (
    <>
      <PageIntro label="Competitions" title="Choose your battle"
        description="Build an Agentic AI project, solve algorithmic problems, or deliver a speech. Explore the format and venue for each competition." />
      <section className="shell-width page-gutter" aria-label="Competitions">
        <Suspense fallback={<EventGrid settings={defaultSettings} />}><CompetitionList /></Suspense>
      </section>
    </>
  );
}

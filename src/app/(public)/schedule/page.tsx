import { Suspense } from "react";
import type { Metadata } from "next";
import { EventTimeline, PageIntro } from "@/app/components/EventPresentation";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { defaultSettings } from "@/lib/events";

export const metadata: Metadata = {
  title: "Schedule",
  description: "Find Geekathon 2K27 event dates, competition timing, and schedule updates.",
};

async function LiveSchedule() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventTimeline settings={settings} /></>;
}

export default function SchedulePage() {
  return (
    <>
      <PageIntro label="Event schedule" title="The road to Geekathon"
        description="Check dates, competition times, and venue details as organizers release the schedule." />
      <section className="shell-width page-gutter" aria-label="Event timeline">
        <Suspense fallback={<EventTimeline settings={defaultSettings} />}><LiveSchedule /></Suspense>
      </section>
    </>
  );
}

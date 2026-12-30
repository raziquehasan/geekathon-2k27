import { Suspense } from "react";
import type { Metadata } from "next";
import EventDetails, { EventIntro } from "@/app/components/EventDetails";
import { LoadingPanel } from "@/app/components/PublicStates";
import { events } from "@/lib/events";

const slug = "english-speaking";
export const metadata: Metadata = { title: events[slug].title, description: events[slug].description };

export default function EventPage() {
  return (
    <>
      <EventIntro slug={slug} />
      <Suspense fallback={<div className="shell-width page-gutter"><LoadingPanel /></div>}>
        <EventDetails slug={slug} />
      </Suspense>
    </>
  );
}

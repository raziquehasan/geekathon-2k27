import { Suspense } from "react";
import EventDetails, { EventIntro } from "@/app/components/EventDetails";
import ProjectShowcase from "@/app/components/ProjectShowcase";
import { LoadingPanel } from "@/app/components/PublicStates";
import { events } from "@/lib/events";
import { eventMetadata } from "@/lib/event-metadata";

const slug = "agentic-ai";
export const generateMetadata = eventMetadata(events[slug].title, events[slug].description, `/events/${slug}`);

export default function EventPage() {
  return (
    <>
      <EventIntro slug={slug} />
      <Suspense fallback={<div className="shell-width page-gutter"><LoadingPanel /></div>}>
        <EventDetails slug={slug} />
      </Suspense>
      <ProjectShowcase />
    </>
  );
}

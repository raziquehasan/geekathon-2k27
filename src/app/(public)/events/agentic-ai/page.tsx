import { Suspense } from "react";
import EventDetails, { CompetitionRewards, EventIntro } from "@/app/components/EventDetails";
import ProjectShowcase from "@/app/components/ProjectShowcase";
import { LoadingPanel } from "@/app/components/PublicStates";
import { competitionMetadata } from "@/lib/event-metadata";

const slug = "agentic-ai";
export const generateMetadata = competitionMetadata(slug);

export default function EventPage() {
  return (
    <>
      <EventIntro slug={slug} />
      <Suspense fallback={<div className="shell-width page-gutter"><LoadingPanel /></div>}>
        <EventDetails slug={slug} />
      </Suspense>
      <ProjectShowcase />
      <CompetitionRewards slug={slug} />
    </>
  );
}

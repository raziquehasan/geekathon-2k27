import { PageIntro } from "@/app/components/EventPresentation";
import { eventMetadata } from "@/lib/event-metadata";
import { TeamFinder } from "./TeamFinder";

export const generateMetadata = eventMetadata(
  "Find a Team",
  "Browse Skill Issue? teams recruiting members for Geekathon 2K27 and apply to join.",
  "/find-a-team",
);

export default function FindATeamPage() {
  return (
    <>
      <PageIntro
        label="Skill Issue? · Team Finder"
        title="Find a team"
        description="Browse teams recruiting members for the Skill Issue? project showcase and apply with your registration ID. Organizers verify every application before the team leader reviews it."
      />
      <TeamFinder />
    </>
  );
}

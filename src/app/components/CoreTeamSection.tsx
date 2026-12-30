import Image from "next/image";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { getVisibleCoreTeamMembers } from "@/lib/public-data";
import { memberInitials, type CoreTeamMember } from "@/lib/core-team";
import { HomeReveal } from "./HomeReveal";
import { LoadingPanel } from "./PublicStates";
import styles from "../(public)/home.module.css";

const tones = ["cyan", "emerald", "violet", "gold"] as const;

function toneFor(name: string) {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return tones[hash % tones.length];
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function CoreTeamCard({ member }: { member: CoreTeamMember }) {
  return (
    <li className={styles.teamCard} data-tone={toneFor(member.fullName)}>
      <div className={styles.teamAvatar}>
        {member.photoUrl
          ? <Image src={member.photoUrl} alt="" width={76} height={76} unoptimized />
          : <span>{memberInitials(member.fullName)}</span>}
      </div>
      <div className={styles.teamDetails}>
        <h3>{member.fullName}</h3>
        <p>{member.role}</p>
        <span>Batch {member.batch}</span>
      </div>
      <div className={styles.teamSocial}>
        {member.linkedinUrl && (
          <a href={member.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={`${member.fullName} on LinkedIn`}>
            <LinkedInIcon />
          </a>
        )}
        {member.githubUrl && (
          <a href={member.githubUrl} target="_blank" rel="noopener noreferrer" aria-label={`${member.fullName} on GitHub`}>
            <GitHubIcon />
          </a>
        )}
      </div>
    </li>
  );
}

async function LiveCoreTeam() {
  let members: CoreTeamMember[] | null = null;
  try {
    members = await getVisibleCoreTeamMembers();
  } catch {
    members = null;
  }

  if (members === null) {
    return (
      <div className={styles.teamMessage} role="status">
        <Users size={24} aria-hidden="true" />
        <p>Core team profiles are temporarily unavailable.</p>
      </div>
    );
  }

  if (!members.length) {
    return (
      <div className={styles.teamMessage} role="status">
        <Users size={24} aria-hidden="true" />
        <p>Core team profiles will appear here when published.</p>
      </div>
    );
  }

  return (
    <ul className={styles.teamGrid}>
      {members.map((member) => <CoreTeamCard key={member._id} member={member} />)}
    </ul>
  );
}

export function CoreTeamSection() {
  return (
    <section className={styles.teamSection} id="core-team" aria-labelledby="core-team-title">
      <HomeReveal className={"shell-width " + styles.sectionSpace + " " + styles.teamLayout}>
        <div className={styles.centerHeading}>
          <p className="eyebrow">The people behind Geekathon</p>
          <h2 id="core-team-title">Meet the Core Team</h2>
          <p>Meet the minds behind GEEKATHON 2K27, working together to bring innovation, competition, and creativity to MACET.</p>
        </div>
        <Suspense fallback={<LoadingPanel label="Loading core team…" />}>
          <LiveCoreTeam />
        </Suspense>
      </HomeReveal>
    </section>
  );
}

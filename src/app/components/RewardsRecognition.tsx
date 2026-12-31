import { Shuffle, Star } from "lucide-react";
import { competitionMedals, events, showcasePrizeTitles, type EventSlug } from "@/lib/events";
import { HomeReveal } from "./HomeReveal";
import styles from "./rewardsRecognition.module.css";

type RewardsRecognitionProps = {
  slug?: EventSlug;
  descriptions?: readonly string[];
  note?: string;
};

export function RewardsRecognition({ slug, descriptions, note }: RewardsRecognitionProps) {
  const titleId = `rewards-title-${slug ?? "home"}`;
  const hasWildcard = !slug || slug === "agentic-ai";

  return (
    <section className={`shell-width ${styles.section}`} id={slug ? undefined : "prizes"} aria-labelledby={titleId}>
      <h2 id={titleId}>Rewards &amp; Recognition</h2>
      {!slug && <p className={styles.intro}>The top three places in each competition earn medals.</p>}

      <HomeReveal>
        <ol className={styles.podium} role="list">
          {competitionMedals.map(({ title, medal, tone }, index) => (
            <li key={tone} className={styles.place} data-tone={tone}>
              <div className={styles.display} aria-hidden="true">
                <span className={styles.ribbon} />
                <span className={styles.medallion}>
                  <Star size={24} strokeWidth={1.6} />
                </span>
              </div>
              <div className={styles.plinth}>
                <h3>{title}</h3>
                <p className={styles.reward}>{medal}</p>
                {descriptions?.[index] && <p className={styles.description}>{descriptions[index]}</p>}
              </div>
            </li>
          ))}
        </ol>
      </HomeReveal>

      {hasWildcard && (
        <div className={styles.wildcard}>
          <Shuffle size={18} aria-hidden="true" />
          <div>
            <h3>{showcasePrizeTitles[3]}</h3>
            <p>{!slug && `${events["agentic-ai"].title} · `}Pending confirmation</p>
            {descriptions?.[3] && <p className={styles.description}>{descriptions[3]}</p>}
          </div>
        </div>
      )}
      {note && <p className={styles.note}>{note}</p>}
    </section>
  );
}

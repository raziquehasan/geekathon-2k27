import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { PageIntro } from "@/app/components/EventPresentation";
import { LoadingPanel } from "@/app/components/PublicStates";
import { PublishedDate } from "@/app/components/PublishedDate";
import styles from "@/app/components/publicUpdates.module.css";
import { getPublishedProblemStatements } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "Problem Statements",
  description: "Browse official Agentic AI Project Showcase problem statements from Geeky MACET as they are published.",
};

async function Statements() {
  const statements = await getPublishedProblemStatements().catch(() => null);
  if (!statements) return <p className="notice" role="status">Problem statements could not be loaded. Please try again shortly.</p>;

  if (statements.length === 0) {
    return (
      <div className={styles.empty}>
        <FileText size={30} aria-hidden="true" />
        <h2 className={styles.title}>Problem statements will be announced soon.</h2>
        <p className={styles.copy}>Geeky MACET will publish the official project briefs here.</p>
        <Link className="text-link" href="/events/agentic-ai">Explore the Agentic AI event <ArrowRight size={16} /></Link>
      </div>
    );
  }

  return (
    <div className={styles.feed}>
      {statements.map((statement) => (
        <article className={styles.entry} key={statement._id}>
          <div className={styles.meta}>
            <span className={styles.kicker}><FileText size={15} aria-hidden="true" />{statement.category}</span>
            <PublishedDate value={statement.updatedAt} />
          </div>
          <h2 className={styles.title}>{statement.title}</h2>
          <p className={styles.copy}>{statement.description}</p>
          <dl className="guide-list">
            <div><dt>Requirements</dt><dd className="detail-lines">{statement.requirements}</dd></div>
            <div><dt>Expected outcome</dt><dd className="detail-lines">{statement.expectedOutcome}</dd></div>
          </dl>
        </article>
      ))}
    </div>
  );
}

export default function ProblemsPage() {
  return (
    <>
      <PageIntro label="Agentic AI Project Showcase" title="Problem statements"
        description="Find the official project briefs, requirements, and expected outcomes for the showcase." />
      <section className="shell-width page-gutter" aria-label="Published problem statements">
        <Suspense fallback={<LoadingPanel label="Loading problem statements…" />}><Statements /></Suspense>
      </section>
    </>
  );
}

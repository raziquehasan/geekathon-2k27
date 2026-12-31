import Link from "next/link";
import { Suspense } from "react";
import {
  Accessibility, ArrowUpRight, BookOpen, Building2, ChevronDown, ClipboardCheck, CloudLightning,
  Cpu, FileCheck, HeartPulse, Leaf, Lightbulb, MessagesSquare, Presentation, ShieldCheck,
  Sparkles, Sprout, TrainFront, Trophy, Users,
} from "lucide-react";
import { defaultSettings, showcasePrizeTitles, type SiteSettings } from "@/lib/events";
import { readPublicSettings } from "./PublicContent";
import styles from "./projectShowcase.module.css";

const rules = [
  { icon: Users, title: "Who can enter", text: "Students from all branches can enter individually or in teams of up to six, including the team leader." },
  { icon: Cpu, title: "What to build", text: "A working Minimum Viable Product (MVP) is mandatory. You may use AI, ML, LLMs, APIs, automation, no-code tools, or traditional programming." },
  { icon: Presentation, title: "What to bring", text: "Bring your working prototype and demonstrate and explain your solution to the judges. PowerPoint presentations are optional." },
];

const suggestedThemes = {
  "Healthcare and Well-being": { icon: HeartPulse, prompt: "Look for a practical way to support health, access to care, or everyday well-being." },
  "Education and Learning": { icon: BookOpen, prompt: "Explore a challenge students or educators face when learning, teaching, or finding resources." },
  "Environment and Sustainability": { icon: Leaf, prompt: "Consider a local challenge involving waste, energy, water, or conservation." },
  "Disaster Management and Public Safety": { icon: CloudLightning, prompt: "Identify something that could improve preparedness, communication, or community response." },
  "Agriculture and Rural Development": { icon: Sprout, prompt: "Start with a problem faced by farmers or rural communities and the conditions they work in." },
  "Smart Infrastructure": { icon: Building2, prompt: "Think about how people use and maintain shared services, buildings, or public spaces." },
  "Accessibility and Inclusivity": { icon: Accessibility, prompt: "Find a barrier that limits someone’s participation and explore how a prototype could remove it." },
  "Transportation and Mobility": { icon: TrainFront, prompt: "Consider a challenge that makes local journeys difficult, unsafe, or unreliable." },
  "Cybersecurity and Digital Safety": { icon: ShieldCheck, prompt: "Explore how people can protect their information, recognize risks, or use digital services safely." },
  "Open Innovation": { icon: Lightbulb, prompt: "Choose your own real-world problem. Think about who experiences it and what would improve their situation." },
} satisfies Record<string, { icon: typeof Lightbulb; prompt: string }>;

const flow = [
  { icon: ClipboardCheck, label: "Participant reporting and verification" },
  { icon: BookOpen, label: "Opening briefing and explanation of rules" },
  { icon: Presentation, label: "Team-wise solution demonstration" },
  { icon: MessagesSquare, label: "Question-and-answer session with judges" },
  { icon: FileCheck, label: "Evaluation and score compilation" },
  { icon: Trophy, label: "Prize distribution and announcement of results" },
];

const prizeTones = ["gold", "silver", "bronze", "purple"];

function ShowcaseOverview() {
  return (
    <section className={styles.overview} aria-labelledby="showcase-overview-title">
      <div className={styles.overviewCopy}>
        <p className={styles.aiOptional}><Sparkles size={17} aria-hidden="true" /> AI is optional</p>
        <h2 id="showcase-overview-title">Build a prototype for a real problem</h2>
        <p>In this intra-college technical competition, students develop practical technology-based solutions to real-world problems. Bring a working prototype and demonstrate how your idea solves the problem and who it helps.</p>
      </div>
      <div className={styles.rules}>
        <h3>Participation rules</h3>
        <ul>
          {rules.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
              <div><h4>{title}</h4><p>{text}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ShowcaseThemes({ themes, themesConfirmed }: Pick<SiteSettings["showcase"], "themes" | "themesConfirmed">) {
  return (
    <section aria-labelledby="showcase-themes-title">
      <h2 id="showcase-themes-title">{themesConfirmed ? "Project themes" : "Suggested project themes"}</h2>
      <p className={styles.sectionCopy}>Choose a theme below or identify your own real-world problem under Open Innovation.</p>
      <ul className={styles.themeGrid}>
        {themes.map((theme) => {
          const suggestion = Object.hasOwn(suggestedThemes, theme) ? suggestedThemes[theme as keyof typeof suggestedThemes] : undefined;
          const Icon = suggestion?.icon ?? Lightbulb;
          return (
            <li key={theme}>
              <details className={styles.theme}>
                <summary>
                  <Icon className={styles.themeIcon} size={24} strokeWidth={1.65} aria-hidden="true" />
                  <span>{theme}</span>
                  <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
                </summary>
                <p>{suggestion?.prompt ?? "Identify who experiences the problem and what your prototype could improve for them."}</p>
              </details>
            </li>
          );
        })}
      </ul>
      <Link href="/problem-statements" className="text-link">View published problem statements <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}

function ShowcaseFlow() {
  return (
    <section aria-labelledby="showcase-flow-title">
      <h2 id="showcase-flow-title">Competition flow</h2>
      <ol className={styles.flow} role="list">
        {flow.map(({ icon: Icon, label }, index) => (
          <li key={label}>
            <div className={styles.flowMarker} aria-hidden="true">{String(index + 1).padStart(2, "0")}</div>
            <div className={styles.flowCard}>
              <Icon size={22} strokeWidth={1.65} aria-hidden="true" />
              <h3>{label}</h3>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ShowcaseCriteria({ criteria, criteriaConfirmed }: Pick<SiteSettings["showcase"], "criteria" | "criteriaConfirmed">) {
  const total = criteria.reduce((sum, { weight }) => sum + weight, 0);

  return (
    <section className={styles.evaluation} aria-labelledby="showcase-criteria-title">
      <div>
        <h2 id="showcase-criteria-title">How projects are evaluated</h2>
        {!criteriaConfirmed && <p className={styles.proposalLabel}>Proposed Evaluation Criteria — Subject to Final Confirmation</p>}
        <p className={styles.sectionCopy}>Judges prioritize the quality, usefulness, and functionality of a solution over its technical complexity.</p>
      </div>
      <div className={styles.weights}>
        <ul>
          {criteria.map(({ name, weight }) => (
            <li key={name}>
              <div className={styles.weightLabel}><span>{name}</span><strong>{weight}%</strong></div>
              <div className={styles.weightTrack} aria-hidden="true"><span style={{ width: `${weight}%` }} /></div>
            </li>
          ))}
        </ul>
        <p className={styles.total}><span>Total</span><strong>{total}%</strong></p>
      </div>
    </section>
  );
}

function ShowcasePrizes({ descriptions, note }: { descriptions: string[]; note?: string }) {
  return (
    <section aria-labelledby="showcase-prizes-title">
      <h2 id="showcase-prizes-title">Prizes and recognition</h2>
      {!note && !descriptions.some(Boolean) && <p className={styles.sectionCopy}>Exact prizes and rewards are awaiting confirmation.</p>}
      <ul className={styles.prizeGrid}>
        {showcasePrizeTitles.map((title, index) => (
          <li key={title} data-tone={prizeTones[index]}>
            <span className={styles.prizeIcon}><Trophy size={25} strokeWidth={1.65} aria-hidden="true" /></span>
            <h3>{title}</h3>
            {descriptions[index] && <p>{descriptions[index]}</p>}
          </li>
        ))}
      </ul>
      {note && <p className={`detail-lines ${styles.prizeNote}`}>{note}</p>}
    </section>
  );
}

function ShowcaseContent({ settings, prizeNote }: { settings: SiteSettings["showcase"]; prizeNote?: string }) {
  return (
    <>
      <ShowcaseThemes themes={settings.themes} themesConfirmed={settings.themesConfirmed} />
      <ShowcaseFlow />
      <ShowcaseCriteria criteria={settings.criteria} criteriaConfirmed={settings.criteriaConfirmed} />
      <ShowcasePrizes descriptions={settings.prizeDescriptions} note={prizeNote} />
    </>
  );
}

async function LiveShowcaseContent() {
  const { settings } = await readPublicSettings();
  return <ShowcaseContent settings={settings.showcase} prizeNote={settings.events["agentic-ai"].prizes} />;
}

export default function ProjectShowcase() {
  return (
    <div className={`shell-width ${styles.showcase}`}>
      <ShowcaseOverview />
      <Suspense fallback={<ShowcaseContent settings={defaultSettings.showcase} />}><LiveShowcaseContent /></Suspense>
    </div>
  );
}

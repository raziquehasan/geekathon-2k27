import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Braces, CalendarDays, CircleCheck, Compass,
  FilePenLine, Lightbulb, MapPin, Megaphone, Mic, Network, Plus, Swords, Target, Trophy, Users,
} from "lucide-react";
import { EventGrid, EventTimeline } from "@/app/components/EventPresentation";
import { CoreTeamSection } from "@/app/components/CoreTeamSection";
import { HomeReveal } from "@/app/components/HomeReveal";
import { OrganizerProfile, type Organizer } from "@/app/components/OrganizerProfile";
import { ParticleNetwork } from "@/app/components/ParticleNetwork";
import { PublishedDate } from "@/app/components/PublishedDate";
import { RegistrationCountdown } from "@/app/components/RegistrationCountdown";
import { readPublicSettings, SettingsUnavailable } from "@/app/components/PublicContent";
import { LoadingPanel } from "@/app/components/PublicStates";
import { agenticTeamCapacity, defaultSettings, eventSlugs, institution, type SiteSettings } from "@/lib/events";
import { getPublishedAnnouncements } from "@/lib/public-data";
import styles from "./home.module.css";

const benefits = [
  { icon: Braces, title: "Technical innovation", text: "Turn a new idea into an agentic AI prototype you can demonstrate.", tone: "mint" },
  { icon: Lightbulb, title: "Practical learning", text: "Put what you’ve learned in class to work on a live challenge.", tone: "blue" },
  { icon: Target, title: "Problem-solving", text: "Break down complex problems and test your approach.", tone: "cyan" },
  { icon: Mic, title: "Communication", text: "Present your ideas with confidence and clarity.", tone: "violet" },
  { icon: Users, title: "Team collaboration", text: "Bring different strengths to the same project.", tone: "mint" },
  { icon: Trophy, title: "Competitive experience", text: "Practice performing under competition conditions alongside other students.", tone: "blue" },
];

const steps = [
  { icon: Compass, title: "Choose your competition", text: "Explore Agentic AI, DSA, and English Speaking to find the right challenge." },
  { icon: FilePenLine, title: "Complete your registration", text: "Register for an open competition and save your registration ID. A student account is unnecessary." },
  { icon: Network, title: "Create or join an AI team", text: "Team leaders get a unique code. Members register individually with that code. Teams can have one to six members, including the leader." },
  { icon: Swords, title: "Prepare and compete", text: "Follow the official announcements and schedule. Agentic AI participants should prepare a working MVP." },
];

const faq = [
  { question: "Do I need a student account?", answer: "No. Register directly from your chosen competition’s page." },
  { question: "How do I register?", answer: <>Open <Link href="/register">registration</Link>, pick a competition accepting entries, and submit its form. Save the registration ID shown on the confirmation screen.</> },
  { question: "How do I create an AI team?", answer: <>Choose Create a Team on the <Link href="/events/agentic-ai#registration">Agentic AI registration form</Link>. Your confirmation shows the unique code to share with teammates.</> },
  { question: "How do I join an existing team?", answer: <>Choose Join a Team under <Link href="/events/agentic-ai#registration">Agentic AI registration</Link> and submit your own details with the code from your team leader.</> },
  { question: "What is the maximum AI team size?", answer: "An Agentic AI team can have up to six members, including the team leader." },
  { question: "Can I participate individually?", answer: "Yes. DSA and English Speaking are individual competitions. For a solo Agentic AI entry, create a team with yourself as the only member." },
  { question: "Can I participate in multiple competitions?", answer: "Yes. You can register once for each competition." },
  { question: "When will problem statements be released?", answer: <>Check <Link href="/problem-statements">Problem Statements</Link> for releases from Geeky MACET.</> },
  { question: "When will the official schedule be announced?", answer: <>Geeky MACET will post schedule updates on the <Link href="/schedule">schedule page</Link>.</> },
];

type RegistrationState = "open" | "partial" | "closed" | "checking" | "unavailable";

const stateLabel: Record<RegistrationState, string> = {
  open: "Registrations are open!",
  partial: "Selected competitions are accepting registrations",
  closed: "Registration currently closed",
  checking: "Checking registration status",
  unavailable: "Registration status temporarily unavailable",
};

function registrationState(settings: SiteSettings, available: boolean): RegistrationState {
  if (!available) return "unavailable";
  const openCount = eventSlugs.filter((slug) => settings.events[slug].registrationOpen).length;
  if (openCount === 0) return "closed";
  return openCount === eventSlugs.length ? "open" : "partial";
}

function RegistrationSignal({ state }: { state: RegistrationState }) {
  return (
    <p className={styles.registrationSignal} data-state={state}>
      <span aria-hidden="true" />{stateLabel[state]}
    </p>
  );
}

function RegistrationActions({ state, hero = false }: { state: RegistrationState; hero?: boolean }) {
  const acceptsEntries = state === "open" || state === "partial";
  return (
    <div className={styles.actions}>
      <Link className={"button " + styles.primaryButton} href="/register">
        {acceptsEntries ? "Register Now" : "View Registration"} <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <Link className={"button button-quiet " + styles.secondaryButton} href={hero ? "#events" : "/events"}>
        {hero ? "Explore Competitions" : "Explore Events"} {hero && <ArrowDown size={15} aria-hidden="true" />}
      </Link>
    </div>
  );
}

function HeroDetails({ settings, state }: { settings: SiteSettings; state: RegistrationState }) {
  const schedulePublished = settings.datesConfirmed
    && (Boolean(settings.schedule.trim()) || eventSlugs.some((slug) => Boolean(settings.events[slug].dates || settings.events[slug].timing)));

  return (
    <>
      <ul className={styles.heroFacts} aria-label="Event facts">
        <li><Swords size={15} aria-hidden="true" />{eventSlugs.length} Competitions</li>
        <li><Users size={15} aria-hidden="true" />AI Teams of 1–{agenticTeamCapacity} Members</li>
        <li><CalendarDays size={15} aria-hidden="true" />{settings.dates}{!settings.datesConfirmed && <span>— Proposed</span>}</li>
      </ul>
      <div className={styles.heroRegistration}>
        <RegistrationSignal state={state} />
        <RegistrationCountdown schedulePublished={schedulePublished} />
      </div>
      <RegistrationActions state={state} hero />
    </>
  );
}

async function LiveHeroDetails() {
  const { settings, available } = await readPublicSettings();
  return <HeroDetails settings={settings} state={registrationState(settings, available)} />;
}

function HomeHero() {
  return (
    <section className={styles.hero} aria-labelledby="home-title">
      <div className={styles.heroRings} aria-hidden="true" />
      <ParticleNetwork className={styles.network} />
      <div className={styles.heroFrame} aria-hidden="true" />
      <div className={"shell-width " + styles.heroInner}>
        <p className={styles.organizerLabel}><span aria-hidden="true" />Organized by Geeky MACET</p>
        <h1 id="home-title" className={styles.wordmark}><span>GEEKATHON</span>{" "}<strong>2K27</strong></h1>
        <p className={styles.heroTitle}>Where Ideas Become Reality</p>
        <p className={styles.heroTagline}>Code. Create. Communicate.</p>
        <p className={styles.heroCollege}><MapPin size={16} aria-hidden="true" />{institution}, Patna</p>
        <div className={styles.heroDetails}>
          <Suspense fallback={<HeroDetails settings={defaultSettings} state="checking" />}><LiveHeroDetails /></Suspense>
        </div>
      </div>
      <div className={styles.heroEdge} aria-hidden="true" />
    </section>
  );
}

async function HomeEvents() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventGrid settings={settings} /></>;
}

function HomeBenefits() {
  return (
    <section className={styles.benefitSection} aria-labelledby="benefits-title">
      <div className={"shell-width " + styles.sectionSpace}>
        <HomeReveal className={styles.heading}>
          <h2 id="benefits-title">Level up your potential</h2>
        </HomeReveal>
        <HomeReveal>
          <ul className={styles.bento}>
            {benefits.map(({ icon: Icon, title, text, tone }) => (
              <li key={title} data-tone={tone}>
                <Icon className={styles.bentoIcon} size={28} strokeWidth={1.45} aria-hidden="true" />
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ul>
        </HomeReveal>
      </div>
    </section>
  );
}

function HomeJourney() {
  return (
    <section className={"shell-width " + styles.sectionSpace} aria-labelledby="journey-title">
      <HomeReveal className={styles.heading}>
        <h2 id="journey-title">How to participate</h2>
      </HomeReveal>
      <HomeReveal>
        <ol className={styles.journey}>
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li key={title}>
              <span className={styles.stepNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <div className={styles.step}>
                <Icon size={22} strokeWidth={1.55} aria-hidden="true" />
                <h3>{title}</h3><p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </HomeReveal>
    </section>
  );
}

const ranks = [
  { label: "First Place", number: "01", tone: "gold" },
  { label: "Second Place", number: "02", tone: "silver" },
  { label: "Third Place", number: "03", tone: "bronze" },
];

async function HomeRecognition() {
  const { settings, available } = await readPublicSettings();
  const prize = settings.events["agentic-ai"].prizes;
  if (!available) return <SettingsUnavailable />;

  if (prize !== defaultSettings.events["agentic-ai"].prizes) {
    return <p className={"detail-lines " + styles.prizeUpdate}>{prize || "Prize information will be announced later."}</p>;
  }

  return (
    <>
      <ol className={styles.podium}>
        {ranks.map(({ label, number, tone }) => (
          <li key={number} data-tone={tone}>
            <div className={styles.trophy}><Trophy size={42} strokeWidth={1.35} aria-hidden="true" /></div>
            <div className={styles.podiumStep}><b aria-hidden="true">{number}</b><h3>{label}</h3></div>
          </li>
        ))}
      </ol>
      <p className={styles.podiumNote}>Additional special awards may be announced later.</p>
    </>
  );
}

async function HomeSchedule() {
  const { settings, available } = await readPublicSettings();
  return <>{!available && <SettingsUnavailable />}<EventTimeline settings={settings} /></>;
}

async function HomeAnnouncements() {
  const announcements = await getPublishedAnnouncements().catch(() => null);
  if (!announcements?.length) {
    return (
      <div className={styles.announcementCard}>
        <Megaphone size={20} aria-hidden="true" />
        <p>{announcements ? "Official announcements will appear here when published." : "Announcements are temporarily unavailable."}</p>
      </div>
    );
  }

  return (
    <div className={styles.announcementList}>
      {announcements.slice(0, 3).map((announcement) => (
        <article className={styles.announcementCard} key={announcement._id}>
          <Megaphone size={20} aria-hidden="true" />
          <div>
            <PublishedDate value={announcement.updatedAt} />
            <h3>{announcement.title}</h3>
            <p className="detail-lines">{announcement.body}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

function HomeFaq() {
  return (
    <section className={"shell-width " + styles.sectionSpace + " " + styles.faqLayout} id="faq" aria-labelledby="faq-title">
      <HomeReveal className={styles.heading}>
        <h2 id="faq-title">Frequently asked questions</h2>
      </HomeReveal>
      <HomeReveal className={styles.faqList}>
        {faq.map(({ question, answer }) => (
          <details key={question} name="geekathon-faq">
            <summary>{question}<Plus size={19} aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </HomeReveal>
    </section>
  );
}

function HomeOrganizers({ team = [] }: { team?: readonly Organizer[] }) {
  return (
    <section className={styles.organizerSection} aria-labelledby="organizers-title">
      <HomeReveal className={"shell-width " + styles.sectionSpace + " " + styles.organizerLayout}>
        <div className={styles.heading}>
          <p className="eyebrow">Event organizers</p>
          <h2 id="organizers-title">Geeky MACET</h2>
          <p>Geeky MACET brings students together to build working projects, tackle programming challenges, and share ideas on stage.</p>
          <Link href="/about" className="text-link">About Geekathon <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className={styles.campus}>
          <span className={styles.campusLogo}><Image src="/images/macet-logo.png" width={56} height={56} alt="" unoptimized /></span>
          <div>
            <h3>{institution}</h3>
            <p><MapPin size={15} aria-hidden="true" />Gorhna, Neora, Patna, Bihar</p>
            <Link className="text-link" href="#contact">Campus and contact <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
        </div>
        {team.length > 0 && <div className={styles.organizerProfiles}>{team.map((organizer) => <OrganizerProfile key={organizer.name} organizer={organizer} />)}</div>}
      </HomeReveal>
    </section>
  );
}

function FinalActions({ state }: { state: RegistrationState }) {
  return <><RegistrationSignal state={state} /><RegistrationActions state={state} /></>;
}

async function LiveFinalActions() {
  const { settings, available } = await readPublicSettings();
  return <FinalActions state={registrationState(settings, available)} />;
}

export default function Home() {
  return (
    <>
      <HomeHero />

      <section className={"shell-width " + styles.sectionSpace} id="events" aria-labelledby="events-title">
        <HomeReveal className={styles.splitHeading}>
          <div className={styles.heading}>
            <h2 id="events-title">Choose your battle</h2>
            <p>Three competitions. Three ways to showcase your talent.</p>
          </div>
          <Link href="/events" className="text-link">All competitions <ArrowRight size={16} aria-hidden="true" /></Link>
        </HomeReveal>
        <HomeReveal>
          <Suspense fallback={<LoadingPanel label="Loading competitions…" />}><HomeEvents /></Suspense>
        </HomeReveal>
      </section>

      <HomeBenefits />
      <HomeJourney />

      <section className={styles.prizeSection} id="prizes" aria-labelledby="prizes-title">
        <div className={"shell-width " + styles.sectionSpace}>
          <HomeReveal className={styles.centerHeading}>
            <h2 id="prizes-title">Compete. Win. Stand out.</h2>
            <p>Agentic AI Project Showcase prizes and recognition</p>
          </HomeReveal>
          <HomeReveal>
            <Suspense fallback={<LoadingPanel label="Loading prize information…" />}><HomeRecognition /></Suspense>
          </HomeReveal>
        </div>
      </section>

      <div className={"shell-width " + styles.sectionSpace + " " + styles.scheduleLayout}>
        <section aria-labelledby="road-title">
          <HomeReveal className={styles.heading}><h2 id="road-title">The road to Geekathon</h2></HomeReveal>
          <HomeReveal className={styles.timeline}>
            <Suspense fallback={<EventTimeline settings={defaultSettings} />}><HomeSchedule /></Suspense>
          </HomeReveal>
          <Link className="text-link" href="/schedule">View full schedule <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
        <section aria-labelledby="announcements-title">
          <HomeReveal className={styles.heading}><h2 id="announcements-title">Event announcements</h2></HomeReveal>
          <Suspense fallback={<LoadingPanel label="Loading announcements…" />}><HomeAnnouncements /></Suspense>
          <Link className="text-link" href="/announcements">All announcements <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      </div>

      <HomeFaq />
      <CoreTeamSection />
      <HomeOrganizers />

      <div className={"shell-width " + styles.sectionSpace}>
        <section className={styles.finalCta} aria-labelledby="final-cta-title">
          <ParticleNetwork className={styles.network} compact />
          <HomeReveal className={styles.finalContent}>
            <CircleCheck size={28} strokeWidth={1.45} aria-hidden="true" />
            <h2 id="final-cta-title">Ready to make your mark?</h2>
            <p className={styles.finalLead}>Build. Solve. Speak. Compete.</p>
            <Suspense fallback={<FinalActions state="checking" />}><LiveFinalActions /></Suspense>
          </HomeReveal>
        </section>
      </div>
    </>
  );
}

import { formatEventDates, formatEventTime, officialEventDates, type EventDates } from "./event-dates";

export const eventSlugs = ["agentic-ai", "dsa-challenge", "english-speaking"] as const;
export type EventSlug = (typeof eventSlugs)[number];

export function registrationHref(event: EventSlug) {
  return `/register?event=${event}`;
}

export const events = {
  "agentic-ai": {
    title: "Skill Issue?",
    subtitle: "Innovation & Project Showcase",
    tagline: "Turn real-world problems into innovative solutions.",
    description: "Bring a working prototype that solves a real-world problem and demonstrate it to a judging panel. AI is optional.",
    format: "Solo or teams of 1–6 members",
    venue: "Seminar Hall",
  },
  "dsa-challenge": {
    title: "Arey Arrey Array",
    subtitle: "DSA Coding Challenge",
    tagline: "Think. Code. Solve.",
    description: "Put data structures, algorithms and logical thinking to work in an individual coding competition.",
    format: "Individual coding competition",
    venue: "Computer Lab",
  },
  "english-speaking": {
    title: "Itne Log?",
    subtitle: "Public Speaking Competition",
    tagline: "Speak with confidence. Make an impact.",
    description: "Take the stage and express your ideas with confidence, clarity and effective presentation.",
    format: "Individual speaking competition",
    venue: "Seminar Hall",
  },
} satisfies Record<EventSlug, { title: string; subtitle: string; tagline: string; description: string; format: string; venue: string }>;

export const competitionNames = new Intl.ListFormat("en-IN").format(eventSlugs.map((slug) => events[slug].title));

const legacyCompetitionTitles: Record<string, EventSlug> = {
  "agentic ai project showcase": "agentic-ai",
  "dsa coding challenge": "dsa-challenge",
  "english speaking competition": "english-speaking",
  "public speaking competition": "english-speaking",
};

export function updateCompetitionTitle(text: string) {
  if (!text) return text;
  return text.replace(/\b(Agentic AI Project Showcase|DSA Coding Challenge|(?:English|Public) Speaking Competition)\b([.?])?/gi,
    (_match: string, label: string, punctuation: string | undefined, offset: number) => {
      const event = events[legacyCompetitionTitles[label.toLowerCase()]];
      const prefix = text.slice(0, offset).replace(/[\s:—–(|-]+$/, "");
      if (prefix.endsWith(event.title)) return event.subtitle + (punctuation ?? "");
      return event.title + (event.title.endsWith("?") ? "" : punctuation ?? "");
    },
  );
}

export interface CompetitionSettings {
  registrationOpen: boolean;
  dates: string;
  timing: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  rules: string;
  duration: string;
  judgingCriteria: string;
  prizes: string;
}

export interface ShowcaseSettings {
  themes: string[];
  themesConfirmed: boolean;
  criteria: { name: string; weight: number }[];
  criteriaConfirmed: boolean;
  prizeDescriptions: string[];
}

export interface DeadlineSettings {
  registration: string;
  editing: string;
  departure: string;
  joining: string;
}

export const defaultDeadlines: DeadlineSettings = {
  registration: "2027-01-06T00:00",
  editing: "2027-01-06T00:00",
  departure: "2027-01-05T00:00",
  joining: "2027-01-06T00:00",
};

export const deadlineFields = [
  ["registration", "New registration deadline"],
  ["editing", "Student editing deadline"],
  ["departure", "Team departure deadline"],
  ["joining", "Team recruitment and joining deadline"],
] as const;

export interface SiteSettings {
  dates: string;
  datesConfirmed: boolean;
  eventDates: EventDates;
  venue: string;
  schedule: string;
  schedulePublished: boolean;
  registrationDeadline: string;
  deadlines: DeadlineSettings;
  showcase: ShowcaseSettings;
  events: Record<EventSlug, CompetitionSettings>;
}

export const institution = "Maulana Azad College of Engineering & Technology";
export const agenticTeamCapacity = 6;
export const eventVenue = "MACET Campus, Patna";

export const competitionMedals = [
  { title: "First Place", medal: "Gold Medal", tone: "gold" },
  { title: "Second Place", medal: "Silver Medal", tone: "silver" },
  { title: "Third Place", medal: "Bronze Medal", tone: "bronze" },
] as const;
export const showcasePrizeTitles = [
  ...competitionMedals.map(({ title, medal }) => `${title} · ${medal}`),
  "Wildcard team — random selection proposed",
] as const;
export const legacyShowcaseRules = "Teams may have 1–6 members, including the leader. Solo entries are welcome. A working MVP is expected. A PPT is currently optional, subject to organizer confirmation. Rules for pre-built projects and on-site development are pending.";
export const legacyShowcasePrizes = "First, second and third positions. Additional special awards may be announced.";

const emptySlot = { date: "", startTime: "", endTime: "", dates: "", timing: "" };

export const defaultSettings: SiteSettings = {
  dates: formatEventDates(officialEventDates),
  datesConfirmed: true,
  eventDates: officialEventDates,
  venue: eventVenue,
  schedule: "",
  schedulePublished: false,
  registrationDeadline: "",
  deadlines: defaultDeadlines,
  showcase: {
    themes: [
      "Healthcare and Well-being",
      "Education and Learning",
      "Environment and Sustainability",
      "Disaster Management and Public Safety",
      "Agriculture and Rural Development",
      "Smart Infrastructure",
      "Accessibility and Inclusivity",
      "Transportation and Mobility",
      "Cybersecurity and Digital Safety",
      "Open Innovation",
    ],
    themesConfirmed: false,
    criteria: [
      { name: "Innovation & Originality", weight: 30 },
      { name: "Real-World Problem Relevance", weight: 20 },
      { name: "Practical Usefulness & Impact", weight: 20 },
      { name: "Working MVP & Functionality", weight: 20 },
      { name: "Presentation & Demonstration", weight: 10 },
    ],
    criteriaConfirmed: false,
    prizeDescriptions: showcasePrizeTitles.map(() => ""),
  },
  events: {
    "agentic-ai": {
      ...emptySlot,
      registrationOpen: false,
      venue: events["agentic-ai"].venue,
      rules: "",
      duration: "Approximately six hours (proposed)",
      judgingCriteria: "",
      prizes: "",
    },
    "dsa-challenge": {
      ...emptySlot,
      registrationOpen: false,
      venue: events["dsa-challenge"].venue,
      rules: "",
      duration: "",
      judgingCriteria: "",
      prizes: "",
    },
    "english-speaking": {
      ...emptySlot,
      registrationOpen: false,
      venue: events["english-speaking"].venue,
      rules: "",
      duration: "",
      judgingCriteria: "",
      prizes: "",
    },
  },
};
export function formatCompetitionTime(details: CompetitionSettings) {
  const { startTime, endTime, timing } = details;
  if (startTime && endTime) return `${formatEventTime(startTime)} – ${formatEventTime(endTime)} IST`;
  if (startTime) return `Starts at ${formatEventTime(startTime)} IST`;
  if (endTime) return `Ends at ${formatEventTime(endTime)} IST`;
  return timing;
}

export function eventDatesAnnouncement(dates: EventDates) {
  return `Geekathon 2K27 — Official Event Dates Confirmed: ${formatEventDates(dates)}.`;
}

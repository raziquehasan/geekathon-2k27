export const eventSlugs = ["agentic-ai", "dsa-challenge", "english-speaking"] as const;
export type EventSlug = (typeof eventSlugs)[number];

export function registrationHref(event: EventSlug) {
  return `/register?event=${event}`;
}

export const events = {
  "agentic-ai": {
    title: "Agentic AI Project Showcase",
    description: "Build and demonstrate a working MVP that uses agentic AI to solve a real problem.",
    format: "Solo or team of 1–6",
    venue: "Seminar Hall",
  },
  "dsa-challenge": {
    title: "DSA Coding Challenge",
    description: "Put data structures, algorithms and logical thinking to work in an individual coding competition.",
    format: "Individual",
    venue: "Computer Lab",
  },
  "english-speaking": {
    title: "Public Speaking Competition",
    description: "Take the stage and express your ideas with confidence, clarity and effective presentation.",
    format: "Individual",
    venue: "Seminar Hall",
  },
} satisfies Record<EventSlug, { title: string; description: string; format: string; venue: string }>;

export function updateCompetitionTitle(text: string) {
  return text.replace(/\bEnglish Speaking Competition\b/gi, events["english-speaking"].title);
}

export interface CompetitionSettings {
  registrationOpen: boolean;
  dates: string;
  timing: string;
  venue: string;
  rules: string;
  duration: string;
  judgingCriteria: string;
  prizes: string;
}

export interface SiteSettings {
  dates: string;
  datesConfirmed: boolean;
  schedule: string;
  events: Record<EventSlug, CompetitionSettings>;
}

export const institution = "Maulana Azad College of Engineering & Technology";
export const agenticTeamCapacity = 6;

export const defaultSettings: SiteSettings = {
  dates: "4–15 January 2027",
  datesConfirmed: false,
  schedule: "",
  events: {
    "agentic-ai": {
      registrationOpen: false,
      dates: "",
      timing: "",
      venue: events["agentic-ai"].venue,
      rules: "Teams may have 1–6 members, including the leader. Solo entries are welcome. A working MVP is expected. A PPT is currently optional, subject to organizer confirmation. Rules for pre-built projects and on-site development are pending.",
      duration: "",
      judgingCriteria: "",
      prizes: "First, second and third positions. Additional special awards may be announced.",
    },
    "dsa-challenge": {
      registrationOpen: false,
      dates: "",
      timing: "",
      venue: events["dsa-challenge"].venue,
      rules: "",
      duration: "",
      judgingCriteria: "",
      prizes: "",
    },
    "english-speaking": {
      registrationOpen: false,
      dates: "",
      timing: "",
      venue: events["english-speaking"].venue,
      rules: "",
      duration: "",
      judgingCriteria: "",
      prizes: "",
    },
  },
};

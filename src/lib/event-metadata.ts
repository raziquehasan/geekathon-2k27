import type { Metadata } from "next";
import { readPublicSettings } from "@/app/components/PublicContent";
import { formatEventDates } from "./event-dates";
import { events, type EventSlug } from "./events";

const shareImage = { url: "/images/geekathon-hero.webp", alt: "Geekathon 2K27" };

export function eventMetadata(title: string, summary: string, path: string) {
  return async (): Promise<Metadata> => {
    const { settings } = await readPublicSettings();
    const dates = formatEventDates(settings.eventDates);
    const description = `${summary} Official event dates are ${dates} at ${settings.venue}.`;
    const shareTitle = `${title} | ${dates}`;
    return {
      title: path === "/" ? { absolute: shareTitle } : title,
      description,
      alternates: { canonical: path },
      openGraph: {
        type: "website",
        siteName: "Geekathon 2K27",
        url: path,
        title: shareTitle,
        description,
        images: [shareImage],
      },
      twitter: { card: "summary_large_image", title: shareTitle, description, images: [shareImage] },
    };
  };
}

export function competitionMetadata(slug: EventSlug) {
  const { title, subtitle, tagline } = events[slug];
  return eventMetadata(title, `${subtitle}. ${tagline}`, `/events/${slug}`);
}

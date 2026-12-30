import type { MetadataRoute } from "next";
import { eventSlugs } from "@/lib/events";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.SITE_URL;
  if (!siteUrl) return [];

  try {
    const base = new URL(siteUrl);
    if (base.protocol !== "https:" && base.protocol !== "http:") return [];
    const paths = ["/", "/events", ...eventSlugs.map((slug) => `/events/${slug}`), "/problem-statements", "/announcements", "/schedule", "/about", "/register"];
    return paths.map((path) => ({ url: new URL(path, base).href }));
  } catch {
    return [];
  }
}

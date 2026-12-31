import { cache } from "react";
import { defaultSettings } from "@/lib/events";
import { getPublicEventSettings } from "@/lib/public-data";

export const readPublicSettings = cache(async () => {
  try {
    return { settings: await getPublicEventSettings(), available: true };
  } catch {
    return { settings: defaultSettings, available: false };
  }
});

export function SettingsUnavailable() {
  return <p className="notice" role="status">Live event details are temporarily unavailable. Try refreshing the page for updates.</p>;
}

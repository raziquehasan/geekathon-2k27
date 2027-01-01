import type { ClientSession } from "mongoose";
import { parseIstDeadline } from "./event-dates";
import { defaultDeadlines, type DeadlineSettings, type SiteSettings } from "./events";
import { managementClock, type DeadlineCutoffs, type ManagementClock } from "./management-types";
import { getEventSettings } from "./public-data";

export { parseIstDeadline };

export function cutoffsFromDeadlines(deadlines: DeadlineSettings): DeadlineCutoffs {
  const pick = (value: string, fallback: string) => parseIstDeadline(value) ?? parseIstDeadline(fallback) ?? 0;
  return {
    registration: pick(deadlines.registration, defaultDeadlines.registration),
    editing: pick(deadlines.editing, defaultDeadlines.editing),
    departure: pick(deadlines.departure, defaultDeadlines.departure),
    joining: pick(deadlines.joining, defaultDeadlines.joining),
  };
}

export function cutoffsFromSettings(settings: SiteSettings): DeadlineCutoffs {
  return cutoffsFromDeadlines(settings.deadlines);
}

export async function getDeadlineCutoffs(session?: ClientSession): Promise<DeadlineCutoffs> {
  return cutoffsFromSettings(await getEventSettings(session));
}

export async function deadlineClock(session?: ClientSession, serverNow = Date.now()): Promise<ManagementClock> {
  return managementClock(serverNow, await getDeadlineCutoffs(session));
}

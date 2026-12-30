import { ApiError } from "./http";

type Window = { count: number; ends: number };
const runtime = globalThis as typeof globalThis & {
  geekathonRateWindows?: Map<string, Window>;
};
const windows = runtime.geekathonRateWindows ??= new Map();

function count(key: string, limit: number, interval: number, now: number) {
  const entry = windows.get(key);
  if (entry && entry.ends > now) {
    if (entry.count >= limit) throw new ApiError(429, "Too many requests. Please try again in a few minutes.");
    entry.count += 1;
  } else {
    windows.set(key, { count: 1, ends: now + interval });
  }
}

export function limitRequests(request: Request, kind: "registration" | "login") {
  const now = Date.now();
  if (windows.size > 1000) {
    for (const [key, entry] of windows) if (entry.ends <= now) windows.delete(key);
  }
  const address = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim().slice(0, 64) || "local";
  const interval = kind === "login" ? 15 * 60_000 : 5 * 60_000;
  count(`${kind}:all`, kind === "login" ? 30 : 450, interval, now);
  count(`${kind}:ip:${address}`, kind === "login" ? 6 : 80, interval, now);
}

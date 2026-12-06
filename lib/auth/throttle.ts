const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED_EMAILS = 2_000;
const MAX_IN_FLIGHT = 4;
const counters = new Map<string, { count: number; expires: number }>();
let inFlight = 0;

// Small single-process guard. Use shared rate limiting before multi-instance deployment.
export function startAuthAttempt(email: string, action: "signup" | "signin") {
  const now = Date.now();
  for (const [key, entry] of counters) {
    if (entry.expires <= now) counters.delete(key);
  }
  if (inFlight >= MAX_IN_FLIGHT) return null;
  const globalKey = `total:${action}`;
  const emailKey = `${action}:${email}`;
  const global = counters.get(globalKey) ?? { count: 0, expires: now + WINDOW_MS };
  const own = counters.get(emailKey) ?? { count: 0, expires: now + WINDOW_MS };
  if (global.count >= (action === "signup" ? 80 : 240) || own.count >= 8) return null;
  if (counters.size >= MAX_TRACKED_EMAILS && !counters.has(emailKey)) return null;
  global.count++;
  own.count++;
  counters.set(globalKey, global);
  counters.set(emailKey, own);
  inFlight++;
  return () => { inFlight--; };
}

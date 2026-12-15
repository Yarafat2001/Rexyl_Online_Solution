/**
 * Business-hours arithmetic for response commitments.
 *
 * Rexyl operates Sunday–Thursday, 09:00–18:00 in Asia/Dhaka (UTC+6, no DST).
 * SLA due dates are computed with this function, never `now() + interval`, so a
 * brief submitted on Thursday evening is not "late" on Friday morning.
 */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const START_HOUR = 9;
const END_HOUR = 18;
const WORKDAYS = new Set([0, 1, 2, 3, 4]); // Sunday..Thursday

function localParts(ms: number) {
  const d = new Date(ms + DHAKA_OFFSET_MS);
  return {
    day: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    ms: d.getUTCMilliseconds(),
  };
}

function startOfLocalDay(ms: number): number {
  const shifted = ms + DHAKA_OFFSET_MS;
  return shifted - (shifted % DAY_MS) - DHAKA_OFFSET_MS;
}

function nextWorkdayStart(ms: number): number {
  let cursor = startOfLocalDay(ms) + DAY_MS;
  for (let i = 0; i < 14; i += 1) {
    const day = localParts(cursor).day;
    if (WORKDAYS.has(day)) return cursor + START_HOUR * 3600_000;
    cursor += DAY_MS;
  }
  return cursor;
}

/** Add `hours` of working time to `start`, returning a UTC instant. */
export function addBusinessHours(start: Date | string, hours: number): Date {
  let cursor = typeof start === "string" ? new Date(start).getTime() : start.getTime();
  let remaining = Math.max(0, hours);

  // Move into working hours first.
  for (let guard = 0; guard < 400; guard += 1) {
    const p = localParts(cursor);
    if (!WORKDAYS.has(p.day)) {
      cursor = nextWorkdayStart(cursor);
      continue;
    }
    if (p.hour < START_HOUR) {
      cursor = startOfLocalDay(cursor) + START_HOUR * 3600_000;
      continue;
    }
    if (p.hour >= END_HOUR) {
      cursor = nextWorkdayStart(cursor);
      continue;
    }
    break;
  }

  while (remaining > 0) {
    const p = localParts(cursor);
    const endOfDay = startOfLocalDay(cursor) + END_HOUR * 3600_000;
    const available = (endOfDay - cursor) / 3600_000;
    if (remaining <= available) {
      cursor += remaining * 3600_000;
      remaining = 0;
      break;
    }
    remaining -= available;
    cursor = nextWorkdayStart(endOfDay);
    // Skip the (unlikely) case where nextWorkdayStart returns the same day.
    if (localParts(cursor).day !== p.day && localParts(cursor).hour !== START_HOUR) {
      cursor = nextWorkdayStart(cursor);
    }
  }

  return new Date(cursor);
}

export function slaState(dueAt: string | null, submittedAt: string | null): "NONE" | "ON_TRACK" | "AT_RISK" | "BREACHED" {
  if (!dueAt) return "NONE";
  const now = Date.now();
  const due = new Date(dueAt).getTime();
  if (now >= due) return "BREACHED";
  if (submittedAt) {
    const start = new Date(submittedAt).getTime();
    const elapsedRatio = (now - start) / Math.max(1, due - start);
    if (elapsedRatio >= 0.8) return "AT_RISK";
  }
  return "ON_TRACK";
}

export function hoursRemaining(dueAt: string | null): number | null {
  if (!dueAt) return null;
  return Math.max(0, Math.round(((new Date(dueAt).getTime() - Date.now()) / 3600_000) * 10) / 10);
}

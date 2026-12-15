import { describe, expect, it } from "vitest";
import { addBusinessHours, hoursRemaining, slaState } from "@/lib/sla";

/**
 * Dhaka is UTC+6 with no daylight saving. These fixtures are fixed dates so the
 * test does not depend on when it runs.
 */
describe("Dhaka business hours", () => {
  it("does not count the weekend", () => {
    // Thursday 17:00 Dhaka + 8 business hours = Sunday 16:00 Dhaka.
    expect(addBusinessHours("2026-12-17T11:00:00.000Z", 8).toISOString()).toBe("2026-12-20T10:00:00.000Z");
  });

  it("ends exactly at closing time", () => {
    // Sunday 10:00 Dhaka + 8 hours = Sunday 18:00 Dhaka.
    expect(addBusinessHours("2026-12-20T04:00:00.000Z", 8).toISOString()).toBe("2026-12-20T12:00:00.000Z");
  });

  it("rolls into the next working day", () => {
    // Monday 09:00 Dhaka + 10 hours = Tuesday 10:00 Dhaka.
    expect(addBusinessHours("2026-12-21T03:00:00.000Z", 10).toISOString()).toBe("2026-12-22T04:00:00.000Z");
  });

  it("moves an early start into working hours", () => {
    // Wednesday 08:00 Dhaka + 2 business hours = Wednesday 11:00 Dhaka.
    expect(addBusinessHours("2026-12-16T02:00:00.000Z", 2).toISOString()).toBe("2026-12-16T05:00:00.000Z");
  });

  it("skips a non-working day entirely", () => {
    // Friday 12:00 Dhaka + 1 hour = Sunday 10:00 Dhaka.
    expect(addBusinessHours("2026-12-18T06:00:00.000Z", 1).toISOString()).toBe("2026-12-20T04:00:00.000Z");
  });

  it("never produces a negative due date", () => {
    const start = "2026-12-21T03:00:00.000Z";
    expect(addBusinessHours(start, -4).toISOString()).toBe(start);
  });
});

describe("SLA state", () => {
  it("is NONE without a due date", () => {
    expect(slaState(null, null)).toBe("NONE");
  });

  it("is BREACHED once the due instant passes", () => {
    expect(slaState(new Date(Date.now() - 60_000).toISOString(), null)).toBe("BREACHED");
  });

  it("is AT_RISK after 80% of the window has elapsed", () => {
    const submitted = new Date(Date.now() - 9 * 3_600_000).toISOString();
    const due = new Date(Date.now() + 3_600_000).toISOString();
    expect(slaState(due, submitted)).toBe("AT_RISK");
  });

  it("is ON_TRACK early in the window", () => {
    const submitted = new Date(Date.now() - 1 * 3_600_000).toISOString();
    const due = new Date(Date.now() + 7 * 3_600_000).toISOString();
    expect(slaState(due, submitted)).toBe("ON_TRACK");
  });

  it("rounds remaining hours and never goes negative", () => {
    expect(hoursRemaining(null)).toBeNull();
    expect(hoursRemaining(new Date(Date.now() - 3_600_000).toISOString())).toBe(0);
    const two = hoursRemaining(new Date(Date.now() + 2 * 3_600_000).toISOString());
    expect(two).not.toBeNull();
    expect(two!).toBeGreaterThan(1.9);
    expect(two!).toBeLessThanOrEqual(2);
  });
});

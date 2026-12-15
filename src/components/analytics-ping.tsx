"use client";

import { useEffect } from "react";
import type { AnalyticsEventName } from "@/lib/types";

export function trackEvent(
  event: AnalyticsEventName,
  payload?: { path?: string; category?: string; source?: string },
) {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      event,
      path: payload?.path ?? window.location.pathname,
      category: payload?.category,
      source: payload?.source,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      });
    }
  } catch {
    /* non-blocking analytics */
  }
}

export function AnalyticsPing({
  event = "page_view",
  category,
  source,
}: {
  event?: AnalyticsEventName;
  category?: string;
  source?: string;
}) {
  useEffect(() => {
    trackEvent(event, { category, source });
  }, [event, category, source]);

  return null;
}

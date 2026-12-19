"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivityType } from "@/lib/types";

const TYPE_META: Record<ActivityType, { label: string; color: string }> = {
  CALL: { label: "Call", color: "#a43d35" },
  EMAIL: { label: "Email", color: "#315a70" },
  MEETING: { label: "Meeting", color: "#286347" },
  NOTE: { label: "Note", color: "#293b3d" },
  WHATSAPP: { label: "WhatsApp", color: "#4d7c5b" },
  LINKEDIN: { label: "LinkedIn", color: "#536d8a" },
  SAMPLE: { label: "Sample", color: "#805321" },
  SYSTEM: { label: "System", color: "#8b8175" },
};

const TYPE_ORDER: ActivityType[] = [
  "CALL",
  "EMAIL",
  "MEETING",
  "SAMPLE",
  "NOTE",
  "WHATSAPP",
  "LINKEDIN",
  "SYSTEM",
];

function dhakaDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

function formatAxisDate(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export type ActivityChartDatum = {
  type: ActivityType;
  occurredAt: string;
};

type DayBucket = {
  date: string;
  label: string;
} & Partial<Record<ActivityType, number>>;

export function ActivitiesChart({ activities }: { activities: ActivityChartDatum[] }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data, activeTypes } = useMemo(() => {
    const byDay = new Map<string, DayBucket>();
    const seenTypes = new Set<ActivityType>();

    for (const item of activities) {
      const key = dhakaDateKey(item.occurredAt);
      const bucket = byDay.get(key) ?? { date: key, label: formatAxisDate(key) };
      bucket[item.type] = (bucket[item.type] ?? 0) + 1;
      byDay.set(key, bucket);
      seenTypes.add(item.type);
    }

    const sortedDays = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
    const orderedTypes = TYPE_ORDER.filter((type) => seenTypes.has(type));
    return { data: sortedDays, activeTypes: orderedTypes };
  }, [activities]);

  return (
    <section
      className="card"
      aria-labelledby="activities-chart-title"
      style={{ marginBottom: 16 }}
    >
      <div className="between" style={{ marginBottom: 12, alignItems: "flex-start" }}>
        <div>
          <h2 id="activities-chart-title" style={{ fontSize: "1.05rem", marginBottom: 2 }}>
            Activity volume over time
          </h2>
          <p className="small muted" style={{ margin: 0 }}>
            Daily activity counts grouped by type (Dhaka time).
          </p>
        </div>
        <span className="small muted num">
          {activities.length} {activities.length === 1 ? "entry" : "entries"} · {data.length}{" "}
          {data.length === 1 ? "day" : "days"}
        </span>
      </div>

      {data.length === 0 ? (
        <div
          className="small muted"
          style={{
            height: 180,
            display: "grid",
            placeItems: "center",
            border: "1px dashed var(--line)",
            borderRadius: "var(--radius-sm)",
            background: "var(--paper)",
          }}
        >
          No activity data to display for the current filters.
        </div>
      ) : !mounted ? (
        <div
          aria-hidden="true"
          style={{
            height: 240,
            borderRadius: "var(--radius-sm)",
            background: "var(--paper)",
          }}
        />
      ) : (
        <div style={{ width: "100%", height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#d3c8b8" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#586666", fontSize: 12 }}
                axisLine={{ stroke: "#d3c8b8" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#586666", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(41, 59, 61, 0.06)" }}
                contentStyle={{
                  background: "#fbf8f2",
                  border: "1px solid #d3c8b8",
                  borderRadius: 6,
                  fontSize: "0.82rem",
                  color: "#293b3d",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "0.78rem", paddingTop: 6 }} />
              {activeTypes.map((type) => (
                <Bar
                  key={type}
                  dataKey={type}
                  name={TYPE_META[type].label}
                  stackId="activities"
                  fill={TYPE_META[type].color}
                  radius={[2, 2, 0, 0]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/money";

type Point = { date: string; value: number };

const fmtLabel = (d: string, granularity: string) => {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  if (granularity === "month") return dt.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
};

/** Single-series bar chart over time (one measure, one axis). Hover shows the exact value. */
export function TimeBars({ data, kind, granularity, label }: { data: Point[]; kind: "money" | "count"; granularity: string; label: string }) {
  const fmt = (v: number) => (kind === "money" ? formatMoney(v) : v.toLocaleString("en-IN"));
  const compact = (v: number) => (kind === "money" ? `₹${Intl.NumberFormat("en-IN", { notation: "compact" }).format(v / 100)}` : Intl.NumberFormat("en-IN", { notation: "compact" }).format(v));
  return (
    <div className="h-56 w-full" role="img" aria-label={`${label} by ${granularity}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis dataKey="date" tickFormatter={(d) => fmtLabel(d, granularity)} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} tickLine={false} axisLine={{ stroke: "var(--border-strong)" }} minTickGap={24} />
          <YAxis tickFormatter={compact} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} tickLine={false} axisLine={false} width={52} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                  <p className="text-fg-muted">{fmtLabel(String(payload[0].payload.date), granularity === "day" ? "day" : granularity)}{granularity === "week" ? " (week)" : ""}</p>
                  <p className="font-medium text-fg tabular-nums">
                    {label}: {fmt(Number(payload[0].value))}
                  </p>
                </div>
              ) : null
            }
          />
          <Bar dataKey="value" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

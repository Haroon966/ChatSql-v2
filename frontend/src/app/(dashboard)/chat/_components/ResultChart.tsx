"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ChartDisplay } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLORS = ["#4361ee", "#3451d1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899"];

interface Props {
  result: ChartDisplay;
  className?: string;
}

export function ResultChart({ result, className }: Props) {
  const { chartType, chartData } = result;

  if (chartType === "number" && chartData.length === 1) {
    const v = chartData[0]?.value;
    return (
      <div className={className}>
        <div className="rounded-2xl border border-border bg-surface-1 px-6 py-8 text-center">
          <div className="text-micro font-medium uppercase tracking-wide text-text-muted">Result</div>
          <div className="text-display text-brand-600 mt-2">{Number.isFinite(v) ? v.toLocaleString() : "—"}</div>
        </div>
      </div>
    );
  }

  if (!chartData.length) {
    return (
      <div
        className={cn(
          "rounded-xl border border-dashed border-border bg-surface-1 px-4 py-6 text-center text-small text-text-secondary",
          className,
        )}
        role="img"
        aria-label="No chart data for this result"
      >
        <p className="font-medium text-text-primary">No chart to show</p>
        <p className="mt-1 text-text-secondary">The answer above still applies; there were no numeric points to plot.</p>
      </div>
    );
  }

  if (chartType === "line") {
    return (
      <div className={className} style={{ width: "100%", height: 280 }}>
        <ResponsiveContainer>
          <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--text-muted)" />
            <YAxis tick={{ fontSize: 11 }} stroke="var(--text-muted)" />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke="#4361ee" strokeWidth={2} dot />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === "pie") {
    return (
      <div className={className} style={{ width: "100%", height: 300 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={100} label>
              {chartData.map((_, i) => (
                <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (chartType === "bar") {
    return (
      <div className={className} style={{ width: "100%", height: 280 }}>
        <ResponsiveContainer>
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 40, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" angle={-25} textAnchor="end" interval={0} height={70} tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#4361ee" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return null;
}

import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { withTimeout } from "@/lib/withTimeout";
import type { ChartFrequency } from "@/services/analyticsService";
import { getMonitorIdForUser } from "@/services/monitoringService";

/* ============================================================
   ANALYTICS PEAK SERIES (RPC)

   Peak watts per period are grouped in Supabase by
   `public.get_analytics_peak_series` (security invoker) --
   see supabase/analytics_peak_series.sql. The app therefore
   never pulls raw `monitoring_history` rows for these two
   charts (no row-limit truncation).

   A period with no rows comes back with NULL peaks; those
   stay NULL here so the chart can render a gap instead of
   a false 0. A real 0 W reading stays 0.
   ============================================================ */

export interface AnalyticsPeakPoint {
  /** ISO timestamp of the period start (Asia/Manila). */
  periodStart: string;
  /** X-axis label, e.g. "Dec 13", "Wk Dec 07", "Dec 2026", "2026". */
  label: string;
  /** Highest `solar_input` (W) in the period, or null (no data). */
  solarPeakW: number | null;
  /** Highest `current_load` (W) in the period, or null (no data). */
  loadPeakW: number | null;
}

export type AnalyticsPeakResult =
  | { status: "ok"; points: AnalyticsPeakPoint[] }
  | { status: "error"; message: string };

export const PEAK_RPC_FREQUENCY: Record<ChartFrequency, string> = {
  Daily: "day",
  Weekly: "week",
  Monthly: "month",
  Yearly: "year",
};

/** Numeric column -> watts | null. Null/invalid stays null (gap). */
export function toNullableWatts(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

const manilaParts = (periodStart: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatToParts(new Date(periodStart));

/**
 * X label for a period, formatted in Philippine time exactly
 * as the chart views expect: Daily "Dec 13" / Weekly
 * "Wk Dec 07" (2-digit day), Monthly "Dec 2026", Yearly "2026".
 * Client-side formatting is authoritative (the RPC label is
 * only a fallback shape), so every toggle matches `FORMAT`.
 */
export function formatPeakPeriodLabel(
  periodStart: string,
  frequency: ChartFrequency,
): string {
  const date = new Date(periodStart);
  if (Number.isNaN(date.getTime())) return "";
  const parts = manilaParts(periodStart);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const month = get("month");
  const day = get("day").padStart(2, "0");
  const year = get("year");
  switch (frequency) {
    case "Weekly":
      return `Wk ${month} ${day}`;
    case "Monthly":
      return `${month} ${year}`;
    case "Yearly":
      return year;
    case "Daily":
    default:
      return `${month} ${day}`;
  }
}

export function normalizeAnalyticsPeakRows(
  rows: unknown,
  frequency: ChartFrequency,
): AnalyticsPeakPoint[] {
  if (!Array.isArray(rows)) return [];
  const points: AnalyticsPeakPoint[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const periodStart = typeof r.period_start === "string" ? r.period_start : "";
    const time = new Date(periodStart).getTime();
    if (!periodStart || Number.isNaN(time)) continue;
    points.push({
      periodStart,
      // Label from the period + toggle (FORMAT/makeLabel), so the
      // axis text is identical regardless of the RPC label shape.
      label: formatPeakPeriodLabel(periodStart, frequency),
      solarPeakW: toNullableWatts(r.solar_peak_w),
      loadPeakW: toNullableWatts(r.load_peak_w),
    });
  }
  points.sort(
    (a, b) =>
      new Date(a.periodStart).getTime() - new Date(b.periodStart).getTime(),
  );
  return points;
}

/**
 * Fetch peak-watts-per-period for the signed-in user's monitor
 * from the `get_analytics_peak_series` RPC. When `monitorId` is
 * omitted it is resolved from the user's own `monitoring` row;
 * the RPC itself also enforces `user_id = auth.uid()`.
 */
export async function fetchAnalyticsPeakSeries(
  frequency: ChartFrequency,
  monitorIdOverride?: number | null,
): Promise<AnalyticsPeakResult> {
  try {
    const user = await getAuthenticatedUserSafe();
    if (!user) {
      return {
        status: "error",
        message: "You need to sign in to view analytics.",
      };
    }

    const monitorId =
      monitorIdOverride ??
      (await getMonitorIdForUser(user.id).catch(() => null));

    const { data, error } = await withTimeout(
      supabase.rpc("get_analytics_peak_series", {
        p_frequency: PEAK_RPC_FREQUENCY[frequency],
        p_monitor_id: monitorId,
      }),
      undefined,
      "Analytics chart request timed out.",
    );

    if (error) {
      return { status: "error", message: error.message };
    }

    return {
      status: "ok",
      points: normalizeAnalyticsPeakRows(data, frequency),
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Analytics chart request failed.",
    };
  }
}

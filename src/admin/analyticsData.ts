// ============================================================
// ADMIN ANALYTICS DATA
//
// Pure helpers mapping the read-only admin fleet RPC output
// (`get_admin_fleet_overview` + `get_admin_fleet_history`)
// onto the household analytics card layout. No React, no
// Supabase — every function is deterministic and unit-tested.
//
// Units honesty:
//  - `avg_load_w` is already instantaneous-average WATTS.
//  - `solar_wh` / `load_wh` are ENERGY (Wh) summed per bucket;
//    average power in a bucket = Wh / bucketHours.
//  - Battery activity is ESTIMATED from `avg_battery` deltas
//    between buckets (the admin RPC exposes no per-reading
//    charge state).
// ============================================================

import type { AdminHistoryRange } from "@/admin/constants";
import {
  formatBatteryPercent,
  formatEnergyWh,
  formatPowerW,
  formatHistoryLabel,
} from "@/admin/format";
import type {
  AdminFleetHistoryPoint,
  AdminFleetOverview,
} from "@/services/adminService";
import type {
  BatteryActivityKey,
  BatteryActivitySlice,
  ChartFrequency,
} from "@/services/analyticsService";

// Same palette as the household Solar / Load charts
// (src/app/dashboard/analytics.tsx:143-146).
export const ADMIN_SOLAR = "#0B7A4B";
export const ADMIN_SOLAR_FILL = "rgba(11, 122, 75, 0.14)";
export const ADMIN_LOAD = "#EA580C";
export const ADMIN_LOAD_FILL = "rgba(234, 88, 12, 0.14)";

/** Ranges offered on admin cards; RPC caps at 720h so no Yearly. */
export const ADMIN_ANALYTICS_FREQUENCIES: ChartFrequency[] =
  ["Daily", "Weekly", "Monthly"];

const BUCKET_HOURS: Record<AdminHistoryRange, number> = {
  24: 1,
  168: 6,
  720: 24,
};

const FREQUENCY_BY_RANGE: Record<
  AdminHistoryRange,
  ChartFrequency
> = {
  24: "Daily",
  168: "Weekly",
  720: "Monthly",
};

const RANGE_BY_FREQUENCY: Record<
  ChartFrequency,
  AdminHistoryRange
> = {
  Daily: 24,
  Weekly: 168,
  Monthly: 720,
  Yearly: 720,
};

/** Flat-battery tolerance (percentage points) for activity. */
export const BATTERY_FLAT_EPSILON = 0.5;

export function rangeToFrequency(
  range: AdminHistoryRange,
): ChartFrequency {
  return FREQUENCY_BY_RANGE[range];
}

export function frequencyToRange(
  frequency: ChartFrequency,
): AdminHistoryRange {
  return RANGE_BY_FREQUENCY[frequency];
}

export function bucketHoursForRange(
  range: AdminHistoryRange,
): number {
  return BUCKET_HOURS[range];
}

/** True when any bucket actually contains readings. */
export function historyHasSamples(
  points: AdminFleetHistoryPoint[] | null,
): boolean {
  return (points ?? []).some(
    (p) => p.sample_count > 0,
  );
}

function toFinite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

// (no rounding helper — callers format at render time)

/** Chart X labels for a fleet bucket series. */
export function chartLabels(
  points: AdminFleetHistoryPoint[],
  range: AdminHistoryRange,
): string[] {
  return points.map((p) =>
    formatHistoryLabel(p.bucket_start, range),
  );
}

export interface EnergySummary {
  /** Chart series in WATTS, 0 for empty buckets. */
  seriesW: number[];
  /** X labels matching `seriesW`. */
  labels: string[];
  /** Total energy across the range, in Wh. */
  collectedWh: number;
  /** Max power in WATTS across non-empty buckets. */
  peakW: number;
  /** Mean power in WATTS across non-empty buckets. */
  avgW: number;
}

function summarize(
  points: AdminFleetHistoryPoint[],
  range: AdminHistoryRange,
  seriesFor: (p: AdminFleetHistoryPoint) => number,
  energyFor: (p: AdminFleetHistoryPoint) => number,
  seriesIsEnergy: boolean,
): EnergySummary {
  const hours = bucketHoursForRange(range);

  const ordered = [...points].sort(
    (a, b) =>
      new Date(a.bucket_start).getTime() -
      new Date(b.bucket_start).getTime(),
  );

  const seriesW: number[] = [];
  let collectedWh = 0;
  const activePower: number[] = [];

  for (const p of ordered) {
    const energy = Math.max(0, toFinite(energyFor(p)));
    collectedWh += energy;

    if (p.sample_count > 0) {
      // Energy-per-bucket -> average power; W stays W.
      const w = seriesIsEnergy
        ? energy / hours
        : toFinite(seriesFor(p));

      const safeW = Math.max(0, w);
      seriesW.push(safeW);
      activePower.push(safeW);
    } else {
      seriesW.push(0);
    }
  }

  const peakW = activePower.length
    ? Math.max(...activePower)
    : 0;

  const avgW = activePower.length
    ? activePower.reduce((s, v) => s + v, 0) /
      activePower.length
    : 0;

  return {
    seriesW,
    labels: chartLabels(ordered, range),
    collectedWh,
    peakW,
    avgW,
  };
}

/** Solar card: PV energy summed per bucket -> avg W. */
export function summarizeSolar(
  points: AdminFleetHistoryPoint[] | null,
  range: AdminHistoryRange,
): EnergySummary {
  return summarize(
    points ?? [],
    range,
    () => 0,
    (p) => p.solar_wh,
    true,
  );
}

/** Load card: `avg_load_w` is already W + `load_wh`. */
export function summarizeLoad(
  points: AdminFleetHistoryPoint[] | null,
  range: AdminHistoryRange,
): EnergySummary {
  return summarize(
    points ?? [],
    range,
    (p) => p.avg_load_w,
    (p) => p.load_wh,
    false,
  );
}

const ACTIVITY_LABELS: Record<
  BatteryActivityKey,
  string
> = {
  charging: "Charging",
  discharging: "Discharging",
  "pass-through": "Pass-Through",
  idle: "Idle",
};

function pctOf(value: number, total: number): number {
  if (total <= 0) {
    return 0;
  }

  return Math.round((value / total) * 100);
}

/**
 * Estimated battery activity over the range from fleet
 * `avg_battery` bucket deltas. Charging = rose, Discharging =
 * fell, Idle = flat, Pass-Through = existing charge<->discharge
 * direction-flip slice. Always returns 4 slices (BatteryActivityDonut shape).
 */
export function fleetBatteryActivity(
  points: AdminFleetHistoryPoint[] | null,
): BatteryActivitySlice[] {
  const ordered = (points ?? [])
    .filter((p) => p.sample_count > 0)
    .sort(
      (a, b) =>
        new Date(a.bucket_start).getTime() -
        new Date(b.bucket_start).getTime(),
    );

  let charging = 0;
  let discharging = 0;
  let idle = 0;
  let passThrough = 0;

  let prevDir: 1 | -1 | null = null;

  for (let i = 1; i < ordered.length; i++) {
    const delta =
      toFinite(ordered[i].avg_battery) -
      toFinite(ordered[i - 1].avg_battery);

    let dir: 1 | -1 | 0 = 0;

    if (delta > BATTERY_FLAT_EPSILON) {
      dir = 1;
      charging += 1;
    } else if (delta < -BATTERY_FLAT_EPSILON) {
      dir = -1;
      discharging += 1;
    } else {
      idle += 1;
    }

    if (dir !== 0) {
      if (prevDir !== null && dir !== prevDir) {
        passThrough += 1;
      }

      prevDir = dir;
    }
  }

  const total = charging + discharging + idle + passThrough;

  const make = (
    key: BatteryActivityKey,
    value: number,
  ): BatteryActivitySlice => ({
    key,
    label: ACTIVITY_LABELS[key],
    value,
    percent: pctOf(value, total),
  });

  return [
    make("charging", charging),
    make("discharging", discharging),
    make("pass-through", passThrough),
    make("idle", idle),
  ];
}

export interface AdminTile {
  label: string;
  value: string;
}

function formatClock(iso: string | null): string {
  if (!iso) {
    return "—";
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Fleet Snapshot card tiles (two rows of four), reusing
 * `get_admin_fleet_overview`. `Solar 24h` / `Load 24h` are
 * always 24h aggregates from the RPC regardless of chart range.
 */
export function fleetSnapshotTiles(
  overview: AdminFleetOverview | null,
): { row1: AdminTile[]; row2: AdminTile[] } {
  const devices = overview?.device_count ?? 0;
  const online = overview?.online_count ?? 0;

  return {
    row1: [
      {
        label: "Battery",
        value: formatBatteryPercent(
          overview?.avg_battery ?? null,
        ),
      },
      {
        label: "Online",
        value: `${online}/${devices}`,
      },
      { label: "Devices", value: String(devices) },
      {
        label: "Low bat.",
        value: String(overview?.low_battery_count ?? 0),
      },
    ],
    row2: [
      {
        label: "Solar 24h",
        value: formatEnergyWh(overview?.solar_wh_24h ?? 0),
      },
      {
        label: "Load avg",
        value: formatPowerW(overview?.load_w_avg ?? null),
      },
      {
        label: "Load 24h",
        value: formatEnergyWh(overview?.load_wh_24h ?? 0),
      },
      {
        label: "Updated",
        value: formatClock(overview?.last_updated ?? null),
      },
    ],
  };
}


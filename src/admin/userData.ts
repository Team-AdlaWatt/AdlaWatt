// ============================================================
// ADMIN USER DETAIL DATA
//
// Pure helpers for the Users directory + per-user detail modal.
// Maps the admin directory SELECT rows and the client-side
// history aggregate onto the admin tile + chart shapes. No
// React, no Supabase — every function is deterministic and
// unit-tested.
//
// Units honesty:
//  - `solar_wh` / `load_wh` are ENERGY (Wh) summed per bucket.
//  - `avg_load_w` is average instantaneous WATTS.
//  - Battery activity / SoC comes from sampled averages, never
//    from a per-reading charge state.
// ============================================================

import type { AdminHistoryRange } from "@/admin/constants";
import {
  formatBatteryPercent,
  formatEnergyWh,
  formatHistoryLabel,
  formatPowerW,
  formatVoltage,
} from "@/admin/format";
import type { AdminTile } from "@/admin/analyticsData";
import type { BatteryLevelPoint } from "@/components/charts/BatteryLevelChart";
import type {
  AdminFleetHistoryPoint,
  AdminUser,
  AdminUserDetail,
  AdminUserLive,
  AdminUserSeriesPoint,
  AdminUserSummary,
} from "@/services/adminService";

export function userDisplayName(
  user: Pick<AdminUser, "username" | "email" | "id">,
): string {
  return (
    user.username?.trim() ||
    user.email?.trim() ||
    user.id
  );
}

export function isUserOnline(
  deviceStatus: string | null,
): boolean {
  return (deviceStatus ?? "").toLowerCase() === "online";
}

/** Compact "2m ago" style age, capped at an absolute date. */
export function formatRelativeTime(
  iso: string | null,
  now: number = Date.now(),
): string {
  if (!iso) {
    return "—";
  }

  const timestamp = new Date(iso).getTime();

  if (!Number.isFinite(timestamp)) {
    return "—";
  }

  const minutes = Math.floor(
    Math.max(0, now - timestamp) / 60_000,
  );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days}d ago`;
  }

  return new Date(timestamp).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

export function formatUptimePercent(
  onlineSamples: number,
  totalSamples: number,
): string {
  if (totalSamples <= 0) {
    return "—";
  }

  const ratio = Math.min(
    1,
    Math.max(0, onlineSamples / totalSamples),
  );

  return `${Math.round(ratio * 100)}%`;
}

export function detailRangeLabel(
  range: AdminHistoryRange,
): string {
  if (range === 24) {
    return "Last 24 hours";
  }

  if (range === 168) {
    return "Last 7 days";
  }

  return "Last 30 days";
}

function formatCelsius(value: number | null): string {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }

  return `${value.toFixed(1)} °C`;
}

function formatSampleCount(value: number): string {
  return Number.isFinite(value) ? String(value) : "0";
}

/** Summary grid: averages/energy for the selected range. */
export function userSummaryTiles(
  summary: AdminUserSummary | null,
): { row1: AdminTile[]; row2: AdminTile[] } {
  return {
    row1: [
      {
        label: "Battery",
        value: formatBatteryPercent(
          summary?.avg_battery ?? null,
        ),
      },
      {
        label: "Solar",
        value: formatEnergyWh(summary?.solar_wh ?? 0),
      },
      {
        label: "Load",
        value: formatEnergyWh(summary?.load_wh ?? 0),
      },
      {
        label: "Peak load",
        value: formatPowerW(
          summary?.peak_current_load ?? null,
        ),
      },
    ],
    row2: [
      {
        label: "Samples",
        value: formatSampleCount(
          summary?.sample_count ?? 0,
        ),
      },
      {
        label: "Uptime",
        value: formatUptimePercent(
          summary?.online_samples ?? 0,
          summary?.sample_count ?? 0,
        ),
      },
      {
        label: "Voltage",
        value: formatVoltage(
          summary?.avg_voltage ?? null,
        ),
      },
      {
        label: "Interior",
        value: formatCelsius(
          summary?.avg_interior_temp ?? null,
        ),
      },
    ],
  };
}

/** Live device snapshot grid (public.monitoring row). */
export function userLiveTiles(
  live: AdminUserLive | null,
): { row1: AdminTile[]; row2: AdminTile[] } {
  return {
    row1: [
      {
        label: "Battery",
        value: formatBatteryPercent(
          live?.battery_level ?? null,
        ),
      },
      {
        label: "Status",
        value: live?.device_status ?? "—",
      },
      {
        label: "Charge",
        value: live?.battery_status ?? "—",
      },
      {
        label: "Load",
        value: formatPowerW(
          live?.current_load ?? null,
        ),
      },
    ],
    row2: [
      {
        label: "Solar",
        value: formatPowerW(
          live?.solar_input ?? null,
        ),
      },
      {
        label: "Interior",
        value: formatCelsius(
          live?.interior_temp ?? null,
        ),
      },
      {
        label: "Remaining",
        value: live?.time_remaining ?? "—",
      },
      {
        label: "Last seen",
        value: formatRelativeTime(
          live?.last_seen ?? null,
        ),
      },
    ],
  };
}

/** Adapter so the detail series can reuse the fleet chart math. */
export function userSeriesToFleetPoints(
  series: AdminUserSeriesPoint[] | null,
): AdminFleetHistoryPoint[] {
  return (series ?? []).map((point) => ({
    bucket_start: point.bucket_start,
    avg_battery: point.avg_battery ?? 0,
    solar_wh: point.solar_wh,
    avg_load_w: point.avg_load_w ?? 0,
    load_wh: point.load_wh,
    sample_count: point.sample_count,
  }));
}

/** True when the selected range actually contains readings. */
export function userHasHistory(
  detail: AdminUserDetail | null,
): boolean {
  return (
    (detail?.summary.sample_count ?? 0) > 0 &&
    (detail?.series ?? []).some(
      (point) => point.sample_count > 0,
    )
  );
}

/** Battery SoC chart points for the selected range. */
export function batterySeriesPoints(
  detail: AdminUserDetail | null,
  range: AdminHistoryRange,
): BatteryLevelPoint[] {
  return (detail?.series ?? [])
    .filter(
      (point) =>
        point.sample_count > 0 &&
        point.avg_battery != null &&
        Number.isFinite(point.avg_battery),
    )
    .map((point) => ({
      value: point.avg_battery as number,
      label: formatHistoryLabel(
        point.bucket_start,
        range,
      ),
    }));
}

/** Oldest -> newest, used for chart labels/totals. */
export function orderedSeries(
  detail: AdminUserDetail | null,
): AdminUserSeriesPoint[] {
  return [...(detail?.series ?? [])].sort(
    (a, b) =>
      new Date(a.bucket_start).getTime() -
      new Date(b.bucket_start).getTime(),
  );
}

// ============================================================
// ADMIN USER HISTORY MATH
//
// Client-side equivalent of the old `get_admin_user_detail()`
// bucketing. The admin now reads `public.monitoring_history`
// directly through the "Admins can view all monitoring
// history" SELECT policy, so the range summary and the chart
// series are assembled here instead of in SQL.
//
// Mirrors the SQL exactly:
//   bucket    = 1h (<= 24) / 6h (<= 168) / 24h (else)
//   bucket_at = date_bin(bucket, recorded_at, date_trunc('day', now()))
//   series    = floor(now - hours) .. floor(now) inclusive
//
// Every function is deterministic (the clock is passed in), so
// the math is unit-tested without a device clock.
// ============================================================

import type { AdminHistoryRange } from "@/admin/constants";
import type {
  AdminUserSeriesPoint,
  AdminUserSummary,
} from "@/services/adminService";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const BUCKET_HOURS: Record<AdminHistoryRange, number> = {
  24: 1,
  168: 6,
  720: 24,
};

export function bucketHoursForDetailRange(
  range: AdminHistoryRange,
): number {
  return BUCKET_HOURS[range];
}

/** One parsed `monitoring_history` row, already unit-normalized. */
export interface AdminHistorySample {
  recordedAt: number;
  battery: number | null;
  deviceStatus: string | null;
  currentLoad: number | null;
  energyInputWh: number | null;
  energyOutputWh: number | null;
  voltage: number | null;
  interiorTemp: number | null;
}

function numberOrNull(value: unknown): number | null {
  if (value == null) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Tolerant parser for raw PostgREST rows. Bad rows are dropped. */
export function parseHistorySamples(
  rows: unknown[],
): AdminHistorySample[] {
  const samples: AdminHistorySample[] = [];

  for (const entry of rows ?? []) {
    if (entry == null || typeof entry !== "object") {
      continue;
    }

    const row = entry as Record<string, unknown>;
    const recordedAt = new Date(
      String(row.recorded_at ?? ""),
    ).getTime();

    if (!Number.isFinite(recordedAt)) {
      continue;
    }

    samples.push({
      recordedAt,
      battery: numberOrNull(row.battery_level),
      deviceStatus: stringOrNull(row.device_status),
      currentLoad: numberOrNull(row.current_load),
      energyInputWh: numberOrNull(row.energy_input_wh),
      energyOutputWh: numberOrNull(
        row.energy_output_wh,
      ),
      voltage: numberOrNull(row.voltage),
      interiorTemp: numberOrNull(row.interior_temp),
    });
  }

  return samples;
}

function samplesInWindow(
  samples: AdminHistorySample[],
  range: AdminHistoryRange,
  now: number,
): AdminHistorySample[] {
  const cutoff = now - range * HOUR_MS;

  return samples.filter(
    (sample) => sample.recordedAt >= cutoff,
  );
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;

  return Math.round(value * factor) / factor;
}

function roundOrNull(
  value: number | null,
  digits: number,
): number | null {
  return value == null ? null : roundTo(value, digits);
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  let total = 0;

  for (const value of values) {
    total += value;
  }

  return total / values.length;
}

function collect(
  samples: AdminHistorySample[],
  pick: (sample: AdminHistorySample) => number | null,
): number[] {
  const values: number[] = [];

  for (const sample of samples) {
    const value = pick(sample);

    if (value != null) {
      values.push(value);
    }
  }

  return values;
}

/**
 * Range summary. Matches the SQL aggregate: averages ignore
 * NULLs, energy sums treat NULL as 0, counts cover every row.
 */
export function summarizeSamples(
  samples: AdminHistorySample[],
  range: AdminHistoryRange,
  now: number = Date.now(),
): AdminUserSummary {
  const windowed = samplesInWindow(samples, range, now);

  const batteries = collect(windowed, (s) => s.battery);
  const voltages = collect(windowed, (s) => s.voltage);
  const loads = collect(
    windowed,
    (s) => s.currentLoad,
  );
  const temps = collect(
    windowed,
    (s) => s.interiorTemp,
  );

  let solarWh = 0;
  let loadWh = 0;
  let online = 0;
  let offline = 0;
  let lowBattery = 0;

  for (const sample of windowed) {
    solarWh += sample.energyInputWh ?? 0;
    loadWh += sample.energyOutputWh ?? 0;

    if (sample.deviceStatus === "Online") {
      online += 1;
    } else if (sample.deviceStatus === "Offline") {
      offline += 1;
    }

    if (
      sample.battery != null &&
      sample.battery < 20
    ) {
      lowBattery += 1;
    }
  }

  const recorded = windowed.map(
    (sample) => sample.recordedAt,
  );

  return {
    sample_count: windowed.length,
    first_at:
      recorded.length > 0
        ? new Date(
            Math.min(...recorded),
          ).toISOString()
        : null,
    last_at:
      recorded.length > 0
        ? new Date(
            Math.max(...recorded),
          ).toISOString()
        : null,
    avg_battery: roundOrNull(average(batteries), 1),
    min_battery:
      batteries.length > 0
        ? Math.min(...batteries)
        : null,
    max_battery:
      batteries.length > 0
        ? Math.max(...batteries)
        : null,
    avg_voltage: roundOrNull(average(voltages), 2),
    solar_wh: roundTo(solarWh, 1),
    load_wh: roundTo(loadWh, 1),
    avg_current_load: roundOrNull(
      average(loads),
      1,
    ),
    peak_current_load:
      loads.length > 0 ? Math.max(...loads) : null,
    avg_interior_temp: roundOrNull(
      average(temps),
      1,
    ),
    max_interior_temp:
      temps.length > 0 ? Math.max(...temps) : null,
    online_samples: online,
    offline_samples: offline,
    low_battery_samples: lowBattery,
  };
}

/**
 * UTC start of the day containing `epochMs`, matching Postgres
 * `date_trunc('day', now())` on a UTC session (Supabase default).
 */
function utcDayStart(epochMs: number): number {
  return Math.floor(epochMs / DAY_MS) * DAY_MS;
}

/** `date_bin(stride, source, origin)` in milliseconds. */
function binFloor(
  epochMs: number,
  bucketMs: number,
  origin: number,
): number {
  return (
    origin +
    Math.floor((epochMs - origin) / bucketMs) * bucketMs
  );
}

/**
 * Bucketed series for the selected range, including empty
 * buckets (sample_count 0, null averages) exactly like the
 * SQL `generate_series` LEFT JOIN.
 */
export function bucketSamples(
  samples: AdminHistorySample[],
  range: AdminHistoryRange,
  now: number = Date.now(),
): AdminUserSeriesPoint[] {
  const bucketMs =
    bucketHoursForDetailRange(range) * HOUR_MS;
  const windowed = samplesInWindow(samples, range, now);
  const origin = utcDayStart(now);

  const groups = new Map<
    number,
    AdminHistorySample[]
  >();

  for (const sample of windowed) {
    const key = binFloor(
      sample.recordedAt,
      bucketMs,
      origin,
    );
    const group = groups.get(key);

    if (group) {
      group.push(sample);
    } else {
      groups.set(key, [sample]);
    }
  }

  const start = binFloor(
    now - range * HOUR_MS,
    bucketMs,
    origin,
  );
  const end = binFloor(now, bucketMs, origin);

  const series: AdminUserSeriesPoint[] = [];

  for (
    let cursor = start;
    cursor <= end;
    cursor += bucketMs
  ) {
    const group = groups.get(cursor) ?? [];
    const batteries = collect(group, (s) => s.battery);
    const loads = collect(
      group,
      (s) => s.currentLoad,
    );

    let solarWh = 0;
    let loadWh = 0;

    for (const sample of group) {
      solarWh += sample.energyInputWh ?? 0;
      loadWh += sample.energyOutputWh ?? 0;
    }

    series.push({
      bucket_start: new Date(cursor).toISOString(),
      avg_battery: roundOrNull(
        average(batteries),
        1,
      ),
      min_battery:
        batteries.length > 0
          ? Math.min(...batteries)
          : null,
      max_battery:
        batteries.length > 0
          ? Math.max(...batteries)
          : null,
      solar_wh: roundTo(solarWh, 1),
      avg_load_w: roundOrNull(average(loads), 1),
      load_wh: roundTo(loadWh, 1),
      sample_count: group.length,
    });
  }

  return series;
}

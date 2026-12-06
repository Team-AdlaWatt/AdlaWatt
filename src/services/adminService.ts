import { supabase } from "@/lib/supabase";
import type { AdminHistoryRange } from "@/admin/constants";

export interface AdminFleetOverview {
  device_count: number;
  online_count: number;
  avg_battery: number | null;
  low_battery_count: number;
  solar_wh_24h: number;
  load_w_avg: number | null;
  load_wh_24h: number;
  last_updated: string | null;
}

export interface AdminFleetHistoryPoint {
  bucket_start: string;
  avg_battery: number;
  solar_wh: number;
  avg_load_w: number;
  load_wh: number;
  sample_count: number;
}

interface OverviewRpcResult {
  device_count?: number | null;
  online_count?: number | null;
  avg_battery?: number | null;
  low_battery_count?: number | null;
  solar_wh_24h?: number | null;
  load_w_avg?: number | null;
  load_wh_24h?: number | null;
  last_updated?: string | null;
}

interface HistoryRpcResult {
  bucket_start?: string | null;
  avg_battery?: number | null;
  solar_wh?: number | null;
  avg_load_w?: number | null;
  load_wh?: number | null;
  sample_count?: number | null;
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);

  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: unknown): number | null {
  if (value == null) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

export async function getAdminFleetOverview(): Promise<{
  data: AdminFleetOverview | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc(
      "get_admin_fleet_overview",
    );

    if (error) {
      return {
        data: null,
        error:
          error.message || "Failed to load fleet overview",
      };
    }

    if (!data) {
      return {
        data: null,
        error: "Fleet overview is unavailable",
      };
    }

    const result = data as OverviewRpcResult;

    return {
      data: {
        device_count: toNumber(result.device_count),
        online_count: toNumber(result.online_count),
        avg_battery: toNullableNumber(result.avg_battery),
        low_battery_count: toNumber(
          result.low_battery_count,
        ),
        solar_wh_24h: toNumber(result.solar_wh_24h),
        load_w_avg: toNullableNumber(result.load_w_avg),
        load_wh_24h: toNumber(result.load_wh_24h),
        last_updated: result.last_updated ?? null,
      },
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load fleet overview",
    };
  }
}

export async function getAdminFleetHistory(
  range: AdminHistoryRange,
): Promise<{
  data: AdminFleetHistoryPoint[] | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc(
      "get_admin_fleet_history",
      { p_hours: range },
    );

    if (error) {
      return {
        data: null,
        error:
          error.message || "Failed to load fleet history",
      };
    }

    const rows = Array.isArray(data)
      ? (data as HistoryRpcResult[])
      : [];

    return {
      data: rows.map((row) => ({
        bucket_start:
          row.bucket_start ?? new Date().toISOString(),
        avg_battery: toNumber(row.avg_battery),
        solar_wh: toNumber(row.solar_wh),
        avg_load_w: toNumber(row.avg_load_w),
        load_wh: toNumber(row.load_wh),
        sample_count: toNumber(row.sample_count),
      })),
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load fleet history",
    };
  }
}

// ============================================================
// ADMIN USER DIRECTORY
//
// The directory + per-user detail live behind SECURITY DEFINER
// RPCs (supabase/migrations/20261206000000_admin_user_directory.sql)
// because `public.users` RLS only exposes the caller's own row.
// `get_admin_users()` returns every auth account to an admin;
// `get_admin_user_detail()` returns profile + live snapshot +
// windowed history for one account. Neither mutates.
//
// Degradation: on deployments where the new migration has not
// run yet, `getAdminUsers()` falls back to the old direct
// `public.users` select and flags `degraded: true` so the tab can
// explain why it only shows the signed-in admin.
// ============================================================

export interface AdminUser {
  id: string;
  username: string | null;
  email: string | null;
  role: string;
  created_at: string | null;
  onboarding_completed: boolean;
  monitor_id: number | null;
  device_status: string | null;
  battery_level: number | null;
  last_seen: string | null;
  last_recorded_at: string | null;
  samples_24h: number;
}

export interface AdminUserProfile {
  id: string;
  username: string | null;
  email: string | null;
  role: string;
  created_at: string | null;
  onboarding_completed: boolean;
}

export interface AdminUserLive {
  monitor_id: number | null;
  battery_level: number | null;
  battery_status: string | null;
  device_status: string | null;
  last_seen: string | null;
  voltage: number | null;
  current_load: number | null;
  solar_input: number | null;
  interior_temp: number | null;
  time_remaining: string | null;
  energy_input_wh: number | null;
  energy_output_wh: number | null;
}

export interface AdminUserSummary {
  sample_count: number;
  first_at: string | null;
  last_at: string | null;
  avg_battery: number | null;
  min_battery: number | null;
  max_battery: number | null;
  avg_voltage: number | null;
  solar_wh: number;
  load_wh: number;
  avg_current_load: number | null;
  peak_current_load: number | null;
  avg_interior_temp: number | null;
  max_interior_temp: number | null;
  online_samples: number;
  offline_samples: number;
  low_battery_samples: number;
}

export interface AdminUserSeriesPoint {
  bucket_start: string;
  avg_battery: number | null;
  min_battery: number | null;
  max_battery: number | null;
  solar_wh: number;
  avg_load_w: number | null;
  load_wh: number;
  sample_count: number;
}

export interface AdminUserDetail {
  hours: AdminHistoryRange;
  bucket_hours: number;
  profile: AdminUserProfile;
  live: AdminUserLive;
  summary: AdminUserSummary;
  series: AdminUserSeriesPoint[];
}

export interface AdminUsersResult {
  data: AdminUser[] | null;
  error: string | null;
  /** True when the directory RPC is missing and the old
   *  self-row-only select was used instead. */
  degraded: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value != null &&
    typeof value === "object" &&
    !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function readCount(value: unknown): number {
  const parsed = Number(value ?? 0);

  return Number.isFinite(parsed)
    ? Math.max(0, Math.trunc(parsed))
    : 0;
}

function isMissingFunctionError(
  error: { code?: string | null; message?: string | null } | null,
): boolean {
  if (!error) {
    return false;
  }

  const message = (error.message ?? "").toLowerCase();

  return (
    error.code === "PGRST202" ||
    message.includes("could not find the function") ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

function parseAdminUser(value: unknown): AdminUser {
  const row = asRecord(value);

  return {
    id: readString(row.id) ?? "",
    username: readString(row.username),
    email: readString(row.email),
    role: readString(row.role) ?? "household",
    created_at: readString(row.created_at),
    onboarding_completed: readBoolean(
      row.onboarding_completed,
    ),
    monitor_id: toNullableNumber(row.monitor_id),
    device_status: readString(row.device_status),
    battery_level: toNullableNumber(row.battery_level),
    last_seen: readString(row.last_seen),
    last_recorded_at: readString(row.last_recorded_at),
    samples_24h: readCount(row.samples_24h),
  };
}

function parseProfile(value: unknown): AdminUserProfile {
  const row = asRecord(value);

  return {
    id: readString(row.id) ?? "",
    username: readString(row.username),
    email: readString(row.email),
    role: readString(row.role) ?? "household",
    created_at: readString(row.created_at),
    onboarding_completed: readBoolean(
      row.onboarding_completed,
    ),
  };
}

function parseLive(value: unknown): AdminUserLive {
  const row = asRecord(value);

  return {
    monitor_id: toNullableNumber(row.monitor_id),
    battery_level: toNullableNumber(row.battery_level),
    battery_status: readString(row.battery_status),
    device_status: readString(row.device_status),
    last_seen: readString(row.last_seen),
    voltage: toNullableNumber(row.voltage),
    current_load: toNullableNumber(row.current_load),
    solar_input: toNullableNumber(row.solar_input),
    interior_temp: toNullableNumber(row.interior_temp),
    time_remaining: readString(row.time_remaining),
    energy_input_wh: toNullableNumber(row.energy_input_wh),
    energy_output_wh: toNullableNumber(row.energy_output_wh),
  };
}

function parseSummary(value: unknown): AdminUserSummary {
  const row = asRecord(value);

  return {
    sample_count: readCount(row.sample_count),
    first_at: readString(row.first_at),
    last_at: readString(row.last_at),
    avg_battery: toNullableNumber(row.avg_battery),
    min_battery: toNullableNumber(row.min_battery),
    max_battery: toNullableNumber(row.max_battery),
    avg_voltage: toNullableNumber(row.avg_voltage),
    solar_wh: toNumber(row.solar_wh),
    load_wh: toNumber(row.load_wh),
    avg_current_load: toNullableNumber(
      row.avg_current_load,
    ),
    peak_current_load: toNullableNumber(
      row.peak_current_load,
    ),
    avg_interior_temp: toNullableNumber(
      row.avg_interior_temp,
    ),
    max_interior_temp: toNullableNumber(
      row.max_interior_temp,
    ),
    online_samples: readCount(row.online_samples),
    offline_samples: readCount(row.offline_samples),
    low_battery_samples: readCount(
      row.low_battery_samples,
    ),
  };
}

function parseSeries(value: unknown): AdminUserSeriesPoint[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => {
    const row = asRecord(entry);

    return {
      bucket_start:
        readString(row.bucket_start) ??
        new Date().toISOString(),
      avg_battery: toNullableNumber(row.avg_battery),
      min_battery: toNullableNumber(row.min_battery),
      max_battery: toNullableNumber(row.max_battery),
      solar_wh: toNumber(row.solar_wh),
      avg_load_w: toNullableNumber(row.avg_load_w),
      load_wh: toNumber(row.load_wh),
      sample_count: readCount(row.sample_count),
    };
  });
}

function parseRange(
  value: unknown,
  fallback: AdminHistoryRange,
): AdminHistoryRange {
  const parsed = Number(value);

  return parsed === 24 || parsed === 168 || parsed === 720
    ? parsed
    : fallback;
}

function parseUserDetail(
  value: unknown,
  fallbackRange: AdminHistoryRange,
): AdminUserDetail {
  const root = asRecord(value);

  return {
    hours: parseRange(root.hours, fallbackRange),
    bucket_hours:
      toNullableNumber(root.bucket_hours) ?? 1,
    profile: parseProfile(root.profile),
    live: parseLive(root.live),
    summary: parseSummary(root.summary),
    series: parseSeries(root.series),
  };
}

async function getAdminUsersFallback(): Promise<AdminUsersResult> {
  try {
    const { data, error } = await supabase
      .from("users")
      .select("id, username, email, created_at, role")
      .order("created_at", { ascending: false });

    if (error) {
      return {
        data: null,
        error: error.message || "Failed to load users",
        degraded: true,
      };
    }

    const rows = Array.isArray(data) ? data : [];

    return {
      data: rows.map(parseAdminUser),
      error: null,
      degraded: true,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load users",
      degraded: true,
    };
  }
}

export async function getAdminUsers(): Promise<AdminUsersResult> {
  try {
    const { data, error } = await supabase.rpc(
      "get_admin_users",
    );

    if (!error && data != null) {
      const rows = Array.isArray(data) ? data : [];

      return {
        data: rows.map(parseAdminUser),
        error: null,
        degraded: false,
      };
    }

    if (error && isMissingFunctionError(error)) {
      return await getAdminUsersFallback();
    }

    if (error) {
      return {
        data: null,
        error: error.message || "Failed to load users",
        degraded: false,
      };
    }

    return {
      data: null,
      error: "Admin access required",
      degraded: false,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load users",
      degraded: false,
    };
  }
}

export async function getAdminUserDetail(
  userId: string,
  range: AdminHistoryRange,
): Promise<{
  data: AdminUserDetail | null;
  error: string | null;
}> {
  try {
    const { data, error } = await supabase.rpc(
      "get_admin_user_detail",
      {
        p_user_id: userId,
        p_hours: range,
      },
    );

    if (error) {
      if (isMissingFunctionError(error)) {
        return {
          data: null,
          error:
            "User details are unavailable: the admin directory migration is not deployed.",
        };
      }

      const message = (error.message ?? "").toLowerCase();

      if (message.includes("admin only")) {
        return {
          data: null,
          error: "Admin access required",
        };
      }

      if (message.includes("user not found")) {
        return {
          data: null,
          error: "This account no longer exists.",
        };
      }

      return {
        data: null,
        error:
          error.message || "Failed to load user details",
      };
    }

    if (data == null || typeof data !== "object") {
      return {
        data: null,
        error: "User details are unavailable",
      };
    }

    return {
      data: parseUserDetail(data, range),
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load user details",
    };
  }
}

import { supabase } from "@/lib/supabase";
import { withTimeout } from "@/lib/withTimeout";
import type { AdminHistoryRange } from "@/admin/constants";
import {
  bucketHoursForDetailRange,
  bucketSamples,
  parseHistorySamples,
  summarizeSamples,
} from "@/admin/userHistory";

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
// Reads public.users, public.monitoring, and
// public.monitoring_history directly. The admin SELECT policies
// ("Admins can view all users" / "... monitoring" /
// "... monitoring history", see pg_policies) let a
// role = 'admin' session read every row; household sessions
// still only see their own. The database is the gate — no RPC
// and no SECURITY DEFINER function is involved.
//
// monitoring_history is written by a 5-minute cron, so a 30-day
// window is ~8,640 rows. PostgREST caps a single response, so
// history is read in 1,000-row pages and aggregated client-side
// by `src/admin/userHistory.ts` (same math the old RPC used).
// ============================================================

const USER_COLUMNS =
  "id, username, email, role, created_at, onboarding_completed";

const MONITORING_DIRECTORY_COLUMNS =
  'user_id, monitor_id, "ESP32 Status", "INA226 Voltage Percentage", "ESP32 Last seen"';

const MONITORING_DETAIL_COLUMNS = [
  "monitor_id",
  '"INA226 Voltage Percentage"',
  '"INA226 Load Battery status"',
  '"ESP32 Status"',
  '"ESP32 Last seen"',
  '"INA226 Voltage"',
  '"INA226 Load Side battery load"',
  '"INA226 Solar Side input"',
  '"DHT22 Interior Temp"',
  '"INA226 Load battery time remaining"',
  "cumulative_energy_input_wh",
  "cumulative_energy_output_wh",
].join(",");

const HISTORY_COLUMNS = [
  "recorded_at",
  "battery_level",
  "device_status",
  "current_load",
  "energy_input_wh",
  "energy_output_wh",
  "voltage",
  "interior_temp",
].join(",");

export const ADMIN_HISTORY_PAGE_SIZE = 1000;
export const ADMIN_HISTORY_MAX_ROWS = 20000;

const HISTORY_TIMEOUT_MS = 15000;
const DETAIL_HISTORY_MAX_ROWS = 5000;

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
  /** True when the range exceeded ADMIN_HISTORY_MAX_ROWS. */
  truncated?: boolean;
  /** Non-fatal history load issue; profile/live can still render. */
  historyError?: string | null;
}

export interface AdminUsersResult {
  data: AdminUser[] | null;
  error: string | null;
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
    battery_level: toNullableNumber(
      row["INA226 Voltage Percentage"],
    ),
    battery_status: readString(
      row["INA226 Load Battery status"],
    ),
    device_status: readString(row["ESP32 Status"]),
    last_seen: readString(row["ESP32 Last seen"]),
    voltage: toNullableNumber(row["INA226 Voltage"]),
    current_load: toNullableNumber(
      row["INA226 Load Side battery load"],
    ),
    solar_input: toNullableNumber(
      row["INA226 Solar Side input"],
    ),
    interior_temp: toNullableNumber(
      row["DHT22 Interior Temp"],
    ),
    time_remaining: readString(
      row["INA226 Load battery time remaining"],
    ),
    energy_input_wh: toNullableNumber(
      row.cumulative_energy_input_wh,
    ),
    energy_output_wh: toNullableNumber(
      row.cumulative_energy_output_wh,
    ),
  };
}

export async function getAdminUsers(): Promise<AdminUsersResult> {
  try {
    const [usersResult, monitoringResult] =
      await Promise.all([
        supabase
          .from("users")
          .select(USER_COLUMNS)
          .neq("role", "admin")
          .order("created_at", { ascending: false }),
        supabase
          .from("monitoring")
          .select(MONITORING_DIRECTORY_COLUMNS),
      ]);

    if (usersResult.error) {
      return {
        data: null,
        error:
          usersResult.error.message || "Failed to load users",
      };
    }

    if (monitoringResult.error) {
      // The account list is still usable without live
      // telemetry, so log and continue.
      console.error(
        "Admin users monitoring error:",
        monitoringResult.error.message,
      );
    }

    const liveByUser = new Map<
      string,
      Record<string, unknown>
    >();

    const monitoringRows = Array.isArray(
      monitoringResult.data,
    )
      ? monitoringResult.data
      : [];

    for (const entry of monitoringRows) {
      const row = asRecord(entry);
      const userId = readString(row.user_id);

      if (userId) {
        liveByUser.set(userId, row);
      }
    }

    const userRows = Array.isArray(usersResult.data)
      ? usersResult.data
      : [];

    return {
      data: userRows
        .filter((entry) => {
          const row = asRecord(entry);
          const role = (
            readString(row.role) ?? "household"
          ).toLowerCase();
          return role !== "admin";
        })
        .map((entry) => {
          const row = asRecord(entry);
          const live =
            liveByUser.get(readString(row.id) ?? "") ??
            {};

          return {
            id: readString(row.id) ?? "",
            username: readString(row.username),
            email: readString(row.email),
            role: readString(row.role) ?? "household",
            created_at: readString(row.created_at),
            onboarding_completed: readBoolean(
              row.onboarding_completed,
            ),
            monitor_id: toNullableNumber(live.monitor_id),
            device_status: readString(live["ESP32 Status"]),
            battery_level: toNullableNumber(
              live["INA226 Voltage Percentage"],
            ),
            last_seen: readString(live["ESP32 Last seen"]),
            last_recorded_at: readString(
              live["ESP32 Last seen"],
            ),
            samples_24h: 0,
          } satisfies AdminUser;
        }),
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load users",
    };
  }
}

async function loadUserHistory(
  userId: string,
  cutoff: string,
): Promise<{
  rows: unknown[];
  truncated: boolean;
  error: string | null;
}> {
  const rows: unknown[] = [];
  let truncated = false;

  for (
    let pageStart = 0;
    pageStart < DETAIL_HISTORY_MAX_ROWS;
    pageStart += ADMIN_HISTORY_PAGE_SIZE
  ) {
    const page = await withTimeout(
      supabase
        .from("monitoring_history")
        .select(HISTORY_COLUMNS)
        .eq("user_id", userId)
        .gte("recorded_at", cutoff)
        .order("recorded_at", { ascending: true })
        .range(
          pageStart,
          pageStart + ADMIN_HISTORY_PAGE_SIZE - 1,
        ),
      HISTORY_TIMEOUT_MS,
      "User history request timed out.",
    );

    if (page.error) {
      return {
        rows,
        truncated: false,
        error:
          page.error.message ||
          "Failed to load user history",
      };
    }

    const pageRows = Array.isArray(page.data)
      ? page.data
      : [];

    rows.push(...pageRows);

    if (pageRows.length < ADMIN_HISTORY_PAGE_SIZE) {
      break;
    }

    if (
      pageStart + ADMIN_HISTORY_PAGE_SIZE >=
      DETAIL_HISTORY_MAX_ROWS
    ) {
      truncated = true;
    }
  }

  return { rows, truncated, error: null };
}

export async function getAdminUserBaseDetail(
  userId: string,
): Promise<{
  data: Pick<AdminUserDetail, "profile" | "live"> | null;
  error: string | null;
}> {
  try {
    const [profileResult, liveResult] = await Promise.all([
      supabase
        .from("users")
        .select(USER_COLUMNS)
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("monitoring")
        .select(MONITORING_DETAIL_COLUMNS)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (profileResult.error) {
      return {
        data: null,
        error:
          profileResult.error.message ||
          "Failed to load user profile",
      };
    }

    if (!profileResult.data) {
      return {
        data: null,
        error: "This account no longer exists.",
      };
    }

    if (liveResult.error) {
      console.error(
        "Admin user detail monitoring error:",
        liveResult.error.message,
      );
    }

    return {
      data: {
        profile: parseProfile(profileResult.data),
        live: parseLive(liveResult.data ?? {}),
      },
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

export async function getAdminUserHistoryDetail(
  userId: string,
  range: AdminHistoryRange,
): Promise<{
  data: Pick<
    AdminUserDetail,
    "hours" | "bucket_hours" | "summary" | "series" | "truncated" | "historyError"
  >;
  error: null;
}> {
  const now = Date.now();
  const cutoff = new Date(now - range * 3_600_000).toISOString();

  try {
    const history = await loadUserHistory(userId, cutoff);
    if (history.error) {
      console.error("Admin user detail history error:", history.error);
    }
    const samples = history.error ? [] : parseHistorySamples(history.rows);

    return {
      data: {
        hours: range,
        bucket_hours: bucketHoursForDetailRange(range),
        summary: summarizeSamples(samples, range, now),
        series: bucketSamples(samples, range, now),
        truncated: history.truncated,
        historyError: history.error,
      },
      error: null,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load user history";
    console.error("Admin user detail history error:", message);
    return {
      data: {
        hours: range,
        bucket_hours: bucketHoursForDetailRange(range),
        summary: summarizeSamples([], range, now),
        series: bucketSamples([], range, now),
        truncated: false,
        historyError: message,
      },
      error: null,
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
  const now = Date.now();
  const cutoff = new Date(
    now - range * 3_600_000,
  ).toISOString();

  try {
    const [profileResult, liveResult] =
      await Promise.all([
        supabase
          .from("users")
          .select(USER_COLUMNS)
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("monitoring")
          .select(MONITORING_DETAIL_COLUMNS)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);

    if (profileResult.error) {
      return {
        data: null,
        error:
          profileResult.error.message ||
          "Failed to load user profile",
      };
    }

    if (!profileResult.data) {
      return {
        data: null,
        error: "This account no longer exists.",
      };
    }

    if (liveResult.error) {
      console.error(
        "Admin user detail monitoring error:",
        liveResult.error.message,
      );
    }

    const history = await loadUserHistory(
      userId,
      cutoff,
    );

    if (history.error) {
      console.error(
        "Admin user detail history error:",
        history.error,
      );
    }

    const samples = history.error
      ? []
      : parseHistorySamples(history.rows);

    return {
      data: {
        hours: range,
        bucket_hours: bucketHoursForDetailRange(range),
        profile: parseProfile(profileResult.data),
        live: parseLive(liveResult.data ?? {}),
        summary: summarizeSamples(samples, range, now),
        series: bucketSamples(samples, range, now),
        truncated: history.truncated,
        historyError: history.error,
      },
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

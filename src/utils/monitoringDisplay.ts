// ============================================================
// MONITORING DISPLAY HELPERS
// ============================================================
//
// Pure formatting helpers shared by ChartCard and the
// dashboard status banner. Exported for unit tests.
// ============================================================

import type {
  DeviceStatus,
  MonitoringData,
} from "@/services/monitoringSchema";

export const MISSING_VALUE = "--";
export const SENSOR_FAULT_VALUE = "Sensor fault";

export const hasValue = (
  value: number | null | undefined,
): value is number =>
  typeof value === "number" && Number.isFinite(value);

export const hasTemperatureReading = (
  value: number | null | undefined,
): value is number => hasValue(value);

export const formatTemperatureStatusLabel = (
  status: string,
): string =>
  status === "Critical (sensor fault)" ? "Critical" : status;

export const formatMetric = (
  value: number | null | undefined,
  unit = "",
  options?: { decimals?: number },
): string => {
  if (!hasValue(value)) {
    return MISSING_VALUE;
  }

  const decimals = options?.decimals;
  const rendered =
    decimals === undefined ? String(value) : value.toFixed(decimals);

  return unit ? `${rendered}${unit}` : rendered;
};

export const fitTextFontSize = (
  measuredWidth: number,
  targetWidth: number,
  currentFontSize: number,
  minFontSize: number,
): number => {
  if (
    !Number.isFinite(measuredWidth) ||
    !Number.isFinite(targetWidth) ||
    !Number.isFinite(currentFontSize) ||
    measuredWidth <= 0 ||
    targetWidth <= 0 ||
    currentFontSize <= 0 ||
    measuredWidth <= targetWidth
  ) {
    return currentFontSize;
  }

  return Math.max(
    Math.min(minFontSize, currentFontSize),
    Math.floor(
      (currentFontSize * targetWidth) / measuredWidth,
    ),
  );
};

export const formatTemperature = (
  value: number | null | undefined,
): string => {
  if (!hasValue(value)) {
    return SENSOR_FAULT_VALUE;
  }

  return `${value}°C`;
};

// The monitoring row's device_status is the single source of
// truth for online/offline. last_seen is for display and
// realtime anti-rollback only.
type LastSeenSource =
  | { last_seen?: string | null | undefined }
  | null
  | undefined;

export const monitoringLastSeenMs = (
  source: LastSeenSource,
): number => {
  const value = source?.last_seen;

  if (value == null || value === "") {
    return Number.NEGATIVE_INFINITY;
  }

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp)
    ? timestamp
    : Number.NEGATIVE_INFINITY;
};

export const isDeviceOnline = (
  deviceStatus: DeviceStatus | string | null | undefined,
): boolean => deviceStatus === "Online";

export type MonitoringFreshnessReason =
  | "ok"
  | "missing"
  | "offline"
  | "expired";

export interface MonitoringFreshness {
  usable: boolean;
  reason: MonitoringFreshnessReason;
}

type MonitoringFreshnessSource =
  | {
      device_status?: string | null;
      heartbeat_expires_at?: string | null;
    }
  | null
  | undefined;

export const getMonitoringFreshness = (
  source: MonitoringFreshnessSource,
  nowMs: number = Date.now(),
): MonitoringFreshness => {
  if (!source) {
    return { usable: false, reason: "missing" };
  }

  if (!isDeviceOnline(source.device_status)) {
    return { usable: false, reason: "offline" };
  }

  if (!source.heartbeat_expires_at) {
    return { usable: false, reason: "missing" };
  }

  const expiresAt = Date.parse(
    source.heartbeat_expires_at,
  );

  if (!Number.isFinite(expiresAt)) {
    return { usable: false, reason: "missing" };
  }

  if (expiresAt <= nowMs) {
    return { usable: false, reason: "expired" };
  }

  return { usable: true, reason: "ok" };
};

export const isDbReadingFresh = (
  source: MonitoringFreshnessSource,
  nowMs?: number,
): boolean =>
  getMonitoringFreshness(source, nowMs).usable;

// ============================================================
// DERIVED AC OUTPUT (no PZEM columns)
// ============================================================
// The AC Load Output card's AC Voltage / Load Current are
// estimated from data the monitoring row already provides:
// battery state + connected electronics (measured load, or the
// registered electronics wattage as fallback) form the base;
// the solar columns only adjust net battery drain, voltage
// sag, and the solar/battery split of the current. The
// ac_voltage / ac_current database columns are not used.

export const AC_NOMINAL_VOLTAGE_V = 220;
export const AC_MAX_SAG_V = 7;
export const INVERTER_IDLE_W = 6;
export const MAX_SAFE_LOAD_W = 600;
export const BATTERY_NOMINAL_VOLTAGE_V = 12.6;
export const BATTERY_CUTOFF_PCT = 20;

export type DerivedAcSource = "solar" | "battery" | "mixed" | null;

export interface DerivedAcOutput {
  /** Estimated inverter AC output voltage (V); null = "-". */
  acVoltage: number | null;
  /** Estimated load current (A); null = "-". */
  acCurrent: number | null;
  /** Solar-fed portion of acCurrent (A); null when no output. */
  solarAcCurrent: number | null;
  /** Battery-fed portion of acCurrent (A); null when no output. */
  batteryAcCurrent: number | null;
  loadW: number;
  solarPowerW: number;
  netDrainW: number;
  source: DerivedAcSource;
  hasAcLoad: boolean;
}

export interface DeriveAcOutputInput {
  monitoring: MonitoringData | null;
  online: boolean;
  /** Sum of registered/connected electronics watts. */
  electronicsWatts?: number | null;
  electronicsCount?: number | null;
  /** Parent-computed cutoff (e.g. system-flow cutoff). */
  cutoff?: boolean;
}

const finiteNonNegative = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, value);
};

const EMPTY_AC_OUTPUT: DerivedAcOutput = {
  acVoltage: null,
  acCurrent: null,
  solarAcCurrent: null,
  batteryAcCurrent: null,
  loadW: 0,
  solarPowerW: 0,
  netDrainW: 0,
  source: null,
  hasAcLoad: false,
};

export const deriveAcOutput = (
  input: DeriveAcOutputInput,
): DerivedAcOutput => {
  const {
    monitoring: m,
    online,
    electronicsWatts,
    electronicsCount,
    cutoff,
  } = input;

  if (!online || !m) {
    return { ...EMPTY_AC_OUTPUT };
  }

  const batteryLevel = finiteNonNegative(m.battery_level);
  const batteryVoltage = finiteNonNegative(m.voltage);

  // Measured load wins; registered electronics watts are the
  // fallback when the firmware reports no load reading.
  const loadW =
    finiteNonNegative(m.current_load) ??
    finiteNonNegative(electronicsWatts) ??
    0;

  // Solar power: reported input wins, else reconstruct from
  // the panel voltage/current pair.
  const panelV = finiteNonNegative(m.solar_voltage);
  const panelA = finiteNonNegative(m.solar_current);
  const solarPowerW =
    finiteNonNegative(m.solar_input) ??
    (panelV != null && panelA != null ? panelV * panelA : null) ??
    0;

  const netDrainW = Math.max(0, loadW - solarPowerW);
  const batteryShareW = Math.min(netDrainW, loadW);
  const solarShareW = loadW - batteryShareW;

  const isCutoff =
    cutoff === true ||
    batteryLevel == null ||
    batteryLevel <= BATTERY_CUTOFF_PCT;

  const electronicsKnown =
    electronicsCount != null || electronicsWatts != null;
  const hasElectronics =
    electronicsCount != null
      ? electronicsCount > 0
      : electronicsWatts != null
        ? (finiteNonNegative(electronicsWatts) ?? 0) > 0
        : loadW > INVERTER_IDLE_W;

  // Real load output exists when the inverter is on, its draw
  // is above idle, and either electronics are registered as
  // connected or the measured draw itself proves a load.
  const hasAcLoad =
    !isCutoff &&
    loadW > INVERTER_IDLE_W &&
    (hasElectronics ||
      electronicsKnown === false ||
      (finiteNonNegative(m.current_load) ?? 0) > INVERTER_IDLE_W);

  if (!hasAcLoad) {
    return {
      ...EMPTY_AC_OUTPUT,
      loadW,
      solarPowerW,
      netDrainW,
    };
  }

  // Voltage sag: battery droop under load plus the share of
  // drain the battery actually carries (solar relieves it).
  const droopSag =
    batteryVoltage != null
      ? Math.max(0, BATTERY_NOMINAL_VOLTAGE_V - batteryVoltage) * 2
      : 0;
  // Up to 3 V of sag at the 600 W safe-load cap.
  const drainSag =
    (Math.min(netDrainW, MAX_SAFE_LOAD_W) / MAX_SAFE_LOAD_W) * 3;
  const sag = Math.min(AC_MAX_SAG_V, Math.max(0, droopSag + drainSag));
  const acVoltage = AC_NOMINAL_VOLTAGE_V - sag;

  const acCurrent = loadW / acVoltage;
  const solarAcCurrent = solarShareW / acVoltage;
  // Remainder, so solar + battery always sums to the total.
  const batteryAcCurrent = Math.max(0, acCurrent - solarAcCurrent);

  return {
    acVoltage,
    acCurrent,
    solarAcCurrent,
    batteryAcCurrent,
    loadW,
    solarPowerW,
    netDrainW,
    source:
      batteryShareW <= 0
        ? "solar"
        : solarShareW <= 0
          ? "battery"
          : "mixed",
    hasAcLoad: true,
  };
};

// One smoothing step toward a target: exponential blend capped
// by a maximum per-update step, so displayed AC values never
// jump. A null target resets the display to "-".
export const smoothAcValue = (
  previous: number | null,
  target: number | null,
  alpha: number,
  maxStep: number,
): number | null => {
  if (target == null) {
    return null;
  }
  if (previous == null) {
    return target;
  }
  const delta = alpha * (target - previous);
  const clamped = Math.max(-maxStep, Math.min(maxStep, delta));
  return previous + clamped;
};

const SECOND_MS = 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const formatLastSeen = (
  value: string | null | undefined,
  nowMs: number = Date.now(),
): string | null => {
  if (value == null || value === "") {
    return null;
  }

  const timestamp = Date.parse(value);

  if (!Number.isFinite(timestamp)) {
    return null;
  }

  const elapsedMs = Math.max(0, nowMs - timestamp);

  if (elapsedMs < 10 * 1000) {
    return "just now";
  }

  if (elapsedMs < MINUTE_MS) {
    const seconds = Math.floor(elapsedMs / SECOND_MS);

    return `${seconds}s ago`;
  }

  if (elapsedMs < HOUR_MS) {
    const minutes = Math.floor(elapsedMs / MINUTE_MS);

    return `${minutes}m ago`;
  }

  if (elapsedMs < DAY_MS) {
    const hours = Math.floor(elapsedMs / HOUR_MS);

    return `${hours}h ago`;
  }

  const date = new Date(timestamp);

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

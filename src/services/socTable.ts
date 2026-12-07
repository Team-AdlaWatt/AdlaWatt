import { BATTERY_CAPACITY_WH } from "@/constants/battery";

// ============================================================
// USER-PROVIDED RESTED-VOLTAGE SOC TABLE
//
// Source of truth for app-side 3S Li-ion rested-voltage mapping.
// 101 points, 1% steps, 12.600 V -> 100%, 9.000 V -> 0%.
// This is not a factory-verified curve and not a substitute for
// hardware/BMS protection. Voltage-only SoC is an estimate;
// AdlaWatt should prefer energy counting when available.
// ============================================================

export const SOC_TABLE_VOLTAGE_MIN = 9.0;
export const SOC_TABLE_VOLTAGE_MAX = 12.6;
export const SOC_TABLE_CAPACITY_WH = BATTERY_CAPACITY_WH;
export const SOC_TABLE_RESERVE_SOC = 20;

export type SocDoDStatus = "Safe" | "Unsafe";

export interface SocTablePoint {
  soc: number;
  voltage: number;
  note?: string;
}

export interface SocEstimate {
  soc: number;
  dod: number;
  remainingWh: number;
  voltage: number;
  dodStatus: SocDoDStatus;
  note?: string;
}

// Ordered 100 -> 0 by SoC; voltage strictly decreases.
export const SOC_TABLE: readonly SocTablePoint[] = [
  { soc: 100, voltage: 12.6, note: "Full Charge" },
  { soc: 99, voltage: 12.58 },
  { soc: 98, voltage: 12.56 },
  { soc: 97, voltage: 12.54 },
  { soc: 96, voltage: 12.52 },
  { soc: 95, voltage: 12.5 },
  { soc: 94, voltage: 12.48 },
  { soc: 93, voltage: 12.46 },
  { soc: 92, voltage: 12.44 },
  { soc: 91, voltage: 12.42 },
  { soc: 90, voltage: 12.4 },
  { soc: 89, voltage: 12.38 },
  { soc: 88, voltage: 12.36 },
  { soc: 87, voltage: 12.34 },
  { soc: 86, voltage: 12.32 },
  { soc: 85, voltage: 12.3 },
  { soc: 84, voltage: 12.28 },
  { soc: 83, voltage: 12.26 },
  { soc: 82, voltage: 12.24 },
  { soc: 81, voltage: 12.22 },
  { soc: 80, voltage: 12.2 },
  { soc: 79, voltage: 12.17 },
  { soc: 78, voltage: 12.14 },
  { soc: 77, voltage: 12.11 },
  { soc: 76, voltage: 12.08 },
  { soc: 75, voltage: 12.05 },
  { soc: 74, voltage: 12.02 },
  { soc: 73, voltage: 11.99 },
  { soc: 72, voltage: 11.96 },
  { soc: 71, voltage: 11.93 },
  { soc: 70, voltage: 11.9 },
  { soc: 69, voltage: 11.87 },
  { soc: 68, voltage: 11.84 },
  { soc: 67, voltage: 11.81 },
  { soc: 66, voltage: 11.78 },
  { soc: 65, voltage: 11.75 },
  { soc: 64, voltage: 11.72 },
  { soc: 63, voltage: 11.69 },
  { soc: 62, voltage: 11.66 },
  { soc: 61, voltage: 11.63 },
  { soc: 60, voltage: 11.6 },
  { soc: 59, voltage: 11.58 },
  { soc: 58, voltage: 11.56 },
  { soc: 57, voltage: 11.54 },
  { soc: 56, voltage: 11.52 },
  { soc: 55, voltage: 11.5 },
  { soc: 54, voltage: 11.48 },
  { soc: 53, voltage: 11.46 },
  { soc: 52, voltage: 11.44 },
  { soc: 51, voltage: 11.42 },
  { soc: 50, voltage: 11.4, note: "Halfway" },
  { soc: 49, voltage: 11.38 },
  { soc: 48, voltage: 11.36 },
  { soc: 47, voltage: 11.34 },
  { soc: 46, voltage: 11.32 },
  { soc: 45, voltage: 11.3 },
  { soc: 44, voltage: 11.28 },
  { soc: 43, voltage: 11.26 },
  { soc: 42, voltage: 11.24 },
  { soc: 41, voltage: 11.22 },
  { soc: 40, voltage: 11.2 },
  { soc: 39, voltage: 11.18 },
  { soc: 38, voltage: 11.16 },
  { soc: 37, voltage: 11.14 },
  { soc: 36, voltage: 11.12 },
  { soc: 35, voltage: 11.1 },
  { soc: 34, voltage: 11.08 },
  { soc: 33, voltage: 11.06 },
  { soc: 32, voltage: 11.04 },
  { soc: 31, voltage: 11.02 },
  { soc: 30, voltage: 11.0, note: "Low Warning" },
  { soc: 29, voltage: 10.98 },
  { soc: 28, voltage: 10.96 },
  { soc: 27, voltage: 10.94 },
  { soc: 26, voltage: 10.92 },
  { soc: 25, voltage: 10.9 },
  { soc: 24, voltage: 10.88 },
  { soc: 23, voltage: 10.86 },
  { soc: 22, voltage: 10.84 },
  { soc: 21, voltage: 10.82 },
  {
    soc: 20,
    voltage: 10.8,
    note: "Recommended Cutoff (80% DoD)",
  },
  { soc: 19, voltage: 10.77 },
  { soc: 18, voltage: 10.74 },
  { soc: 17, voltage: 10.71 },
  { soc: 16, voltage: 10.68 },
  { soc: 15, voltage: 10.65 },
  { soc: 14, voltage: 10.62 },
  { soc: 13, voltage: 10.59 },
  { soc: 12, voltage: 10.56 },
  { soc: 11, voltage: 10.53 },
  { soc: 10, voltage: 10.5, note: "Critical" },
  { soc: 9, voltage: 10.35 },
  { soc: 8, voltage: 10.2 },
  { soc: 7, voltage: 10.05 },
  { soc: 6, voltage: 9.9 },
  { soc: 5, voltage: 9.75 },
  { soc: 4, voltage: 9.6 },
  { soc: 3, voltage: 9.45 },
  { soc: 2, voltage: 9.3 },
  { soc: 1, voltage: 9.15 },
  {
    soc: 0,
    voltage: 9.0,
    note:
      "Empty / Safe Cutoff (BMS cuts at 8.4V)",
  },
] as const;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export const clampSoc = (soc: number): number =>
  clamp(soc, 0, 100);

export const socFromVoltage = (
  voltage: number | null | undefined,
): number | null => {
  if (!isFiniteNumber(voltage)) return null;
  if (voltage >= SOC_TABLE_VOLTAGE_MAX) return 100;
  if (voltage <= SOC_TABLE_VOLTAGE_MIN) return 0;

  const v = clamp(voltage, SOC_TABLE_VOLTAGE_MIN, SOC_TABLE_VOLTAGE_MAX);

  for (let i = 0; i < SOC_TABLE.length - 1; i++) {
    const high = SOC_TABLE[i];
    const low = SOC_TABLE[i + 1];

    if (v <= high.voltage && v >= low.voltage) {
      const span = low.voltage - high.voltage;
      if (span === 0) return high.soc;
      const t = (v - high.voltage) / span;
      return clampSoc(high.soc + t * (low.soc - high.soc));
    }
  }

  return null;
};

export const remainingWhFromSoc = (
  soc: number | null | undefined,
): number | null => {
  if (!isFiniteNumber(soc)) return null;
  const remainingWh = (clampSoc(soc) / 100) * SOC_TABLE_CAPACITY_WH;
  return Math.round(remainingWh * 100) / 100;
};

export const dodFromSoc = (
  soc: number | null | undefined,
): number | null => {
  if (!isFiniteNumber(soc)) return null;
  return 100 - clampSoc(soc);
};

export const dodStatusFromSoc = (
  soc: number | null | undefined,
): SocDoDStatus | null => {
  if (!isFiniteNumber(soc)) return null;
  return clampSoc(soc) <= SOC_TABLE_RESERVE_SOC
    ? "Unsafe"
    : "Safe";
};

export const socEstimateFromVoltage = (
  voltage: number | null | undefined,
): SocEstimate | null => {
  const soc = socFromVoltage(voltage);
  if (soc === null || !isFiniteNumber(voltage)) return null;

  const clampedVoltage = clamp(
    voltage,
    SOC_TABLE_VOLTAGE_MIN,
    SOC_TABLE_VOLTAGE_MAX,
  );

  const note = SOC_TABLE.find(
    (point) => point.soc === Math.floor(soc + 0.00001),
  )?.note;

  return {
    soc,
    dod: dodFromSoc(soc) ?? 100 - soc,
    remainingWh: remainingWhFromSoc(soc) ?? 0,
    voltage: clampedVoltage,
    dodStatus: dodStatusFromSoc(soc) ?? "Safe",
    note,
  };
};

export interface SocTableBatteryState {
  soc: number;
  voltage: number;
  remainingWh: number;
  dod?: SocDoDStatus;
}

export const applySocTableToBatteryState = <
  T extends SocTableBatteryState,
>(battery: T): T => {
  const tableSoc = socFromVoltage(battery.voltage);
  if (tableSoc === null) return battery;

  // Follow the provided rested-voltage table, but never clear
  // a stronger safety signal already present in battery state.
  const existingSoc = isFiniteNumber(battery.soc)
    ? clampSoc(battery.soc)
    : 100;
  const soc = Math.min(existingSoc, tableSoc);
  const tableRemainingWh = remainingWhFromSoc(tableSoc) ?? 0;
  const existingRemainingWh =
    isFiniteNumber(battery.remainingWh) && battery.remainingWh >= 0
      ? battery.remainingWh
      : tableRemainingWh;
  const remainingWh = Math.min(
    existingRemainingWh,
    tableRemainingWh,
  );
  const dod =
    battery.dod === "Unsafe" || dodStatusFromSoc(soc) === "Unsafe"
      ? "Unsafe"
      : "Safe";

  return {
    ...battery,
    soc,
    remainingWh,
    dod,
  };
};

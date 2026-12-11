import {
  BATTERY_CAPACITY_WH,
  BATTERY_RESERVE_WH,
  BATTERY_USABLE_WH,
} from "@/constants/battery";

// ============================================================
// USER-PROVIDED RESTED-VOLTAGE SOC TABLE
//
// Source of truth for app-side 3S Li-ion rested-voltage mapping.
// 101 points, 1% steps, 12.600 V -> 100%, 9.000 V -> 0%.
// Each row saves Voltage, SoC, DoD, Remaining Energy (Wh) and Notes,
// exactly as the user-provided table.
// Bank: one 60 Ah 3S @ 12.6 V = 756.0 Wh. 80% DoD cutoff
// 10.80 V / 20% SoC -> 151.2 Wh reserve, 604.8 Wh safe per cycle.
// This is not a factory-verified curve and not a substitute for
// hardware/BMS protection. Table 0% = 9.00 V; hardware BMS cutoff
// ~8.4 V is separate. Voltage-only SoC is an estimate;
// AdlaWatt should prefer energy counting when available.
// ============================================================

export const SOC_TABLE_VOLTAGE_MIN = 9.0;
export const SOC_TABLE_VOLTAGE_MAX = 12.6;
export const SOC_TABLE_CAPACITY_WH = BATTERY_CAPACITY_WH;
/** 20% SoC protected reserve (= 80% DoD cutoff at 10.80 V). */
export const SOC_TABLE_RESERVE_WH = BATTERY_RESERVE_WH;
/** 80% depth-of-discharge window available to loads. */
export const SOC_TABLE_USABLE_WH = BATTERY_USABLE_WH;
export const SOC_TABLE_RESERVE_SOC = 20;

export type SocDoDStatus = "Safe" | "Unsafe";

export interface SocTablePoint {
  soc: number;
  voltage: number;
  /** Depth of discharge = 100 - soc. */
  dod: number;
  /** Remaining energy at 756 Wh capacity basis, saved per user table. */
  remainingWh: number;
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
  { soc: 100, voltage: 12.6, dod: 0, remainingWh: 756.0, note: "Full Charge" },
  { soc: 99, voltage: 12.58, dod: 1, remainingWh: 748.4 },
  { soc: 98, voltage: 12.56, dod: 2, remainingWh: 740.9 },
  { soc: 97, voltage: 12.54, dod: 3, remainingWh: 733.3 },
  { soc: 96, voltage: 12.52, dod: 4, remainingWh: 725.8 },
  { soc: 95, voltage: 12.5, dod: 5, remainingWh: 718.2 },
  { soc: 94, voltage: 12.48, dod: 6, remainingWh: 710.6 },
  { soc: 93, voltage: 12.46, dod: 7, remainingWh: 703.1 },
  { soc: 92, voltage: 12.44, dod: 8, remainingWh: 695.5 },
  { soc: 91, voltage: 12.42, dod: 9, remainingWh: 688.0 },
  { soc: 90, voltage: 12.4, dod: 10, remainingWh: 680.4 },
  { soc: 89, voltage: 12.38, dod: 11, remainingWh: 672.8 },
  { soc: 88, voltage: 12.36, dod: 12, remainingWh: 665.3 },
  { soc: 87, voltage: 12.34, dod: 13, remainingWh: 657.7 },
  { soc: 86, voltage: 12.32, dod: 14, remainingWh: 650.2 },
  { soc: 85, voltage: 12.3, dod: 15, remainingWh: 642.6 },
  { soc: 84, voltage: 12.28, dod: 16, remainingWh: 635.0 },
  { soc: 83, voltage: 12.26, dod: 17, remainingWh: 627.5 },
  { soc: 82, voltage: 12.24, dod: 18, remainingWh: 619.9 },
  { soc: 81, voltage: 12.22, dod: 19, remainingWh: 612.4 },
  { soc: 80, voltage: 12.2, dod: 20, remainingWh: 604.8 },
  { soc: 79, voltage: 12.17, dod: 21, remainingWh: 597.2 },
  { soc: 78, voltage: 12.14, dod: 22, remainingWh: 589.7 },
  { soc: 77, voltage: 12.11, dod: 23, remainingWh: 582.1 },
  { soc: 76, voltage: 12.08, dod: 24, remainingWh: 574.6 },
  { soc: 75, voltage: 12.05, dod: 25, remainingWh: 567.0 },
  { soc: 74, voltage: 12.02, dod: 26, remainingWh: 559.4 },
  { soc: 73, voltage: 11.99, dod: 27, remainingWh: 551.9 },
  { soc: 72, voltage: 11.96, dod: 28, remainingWh: 544.3 },
  { soc: 71, voltage: 11.93, dod: 29, remainingWh: 536.8 },
  { soc: 70, voltage: 11.9, dod: 30, remainingWh: 529.2 },
  { soc: 69, voltage: 11.87, dod: 31, remainingWh: 521.6 },
  { soc: 68, voltage: 11.84, dod: 32, remainingWh: 514.1 },
  { soc: 67, voltage: 11.81, dod: 33, remainingWh: 506.5 },
  { soc: 66, voltage: 11.78, dod: 34, remainingWh: 499.0 },
  { soc: 65, voltage: 11.75, dod: 35, remainingWh: 491.4 },
  { soc: 64, voltage: 11.72, dod: 36, remainingWh: 483.8 },
  { soc: 63, voltage: 11.69, dod: 37, remainingWh: 476.3 },
  { soc: 62, voltage: 11.66, dod: 38, remainingWh: 468.7 },
  { soc: 61, voltage: 11.63, dod: 39, remainingWh: 461.2 },
  { soc: 60, voltage: 11.6, dod: 40, remainingWh: 453.6 },
  { soc: 59, voltage: 11.58, dod: 41, remainingWh: 446.0 },
  { soc: 58, voltage: 11.56, dod: 42, remainingWh: 438.5 },
  { soc: 57, voltage: 11.54, dod: 43, remainingWh: 430.9 },
  { soc: 56, voltage: 11.52, dod: 44, remainingWh: 423.4 },
  { soc: 55, voltage: 11.5, dod: 45, remainingWh: 415.8 },
  { soc: 54, voltage: 11.48, dod: 46, remainingWh: 408.2 },
  { soc: 53, voltage: 11.46, dod: 47, remainingWh: 400.7 },
  { soc: 52, voltage: 11.44, dod: 48, remainingWh: 393.1 },
  { soc: 51, voltage: 11.42, dod: 49, remainingWh: 385.6 },
  { soc: 50, voltage: 11.4, dod: 50, remainingWh: 378.0, note: "Halfway" },
  { soc: 49, voltage: 11.38, dod: 51, remainingWh: 370.4 },
  { soc: 48, voltage: 11.36, dod: 52, remainingWh: 362.9 },
  { soc: 47, voltage: 11.34, dod: 53, remainingWh: 355.3 },
  { soc: 46, voltage: 11.32, dod: 54, remainingWh: 347.8 },
  { soc: 45, voltage: 11.3, dod: 55, remainingWh: 340.2 },
  { soc: 44, voltage: 11.28, dod: 56, remainingWh: 332.6 },
  { soc: 43, voltage: 11.26, dod: 57, remainingWh: 325.1 },
  { soc: 42, voltage: 11.24, dod: 58, remainingWh: 317.5 },
  { soc: 41, voltage: 11.22, dod: 59, remainingWh: 310.0 },
  { soc: 40, voltage: 11.2, dod: 60, remainingWh: 302.4 },
  { soc: 39, voltage: 11.18, dod: 61, remainingWh: 294.8 },
  { soc: 38, voltage: 11.16, dod: 62, remainingWh: 287.3 },
  { soc: 37, voltage: 11.14, dod: 63, remainingWh: 279.7 },
  { soc: 36, voltage: 11.12, dod: 64, remainingWh: 272.2 },
  { soc: 35, voltage: 11.1, dod: 65, remainingWh: 264.6 },
  { soc: 34, voltage: 11.08, dod: 66, remainingWh: 257.0 },
  { soc: 33, voltage: 11.06, dod: 67, remainingWh: 249.5 },
  { soc: 32, voltage: 11.04, dod: 68, remainingWh: 241.9 },
  { soc: 31, voltage: 11.02, dod: 69, remainingWh: 234.4 },
  { soc: 30, voltage: 11.0, dod: 70, remainingWh: 226.8, note: "Low Warning" },
  { soc: 29, voltage: 10.98, dod: 71, remainingWh: 219.2 },
  { soc: 28, voltage: 10.96, dod: 72, remainingWh: 211.7 },
  { soc: 27, voltage: 10.94, dod: 73, remainingWh: 204.1 },
  { soc: 26, voltage: 10.92, dod: 74, remainingWh: 196.6 },
  { soc: 25, voltage: 10.9, dod: 75, remainingWh: 189.0 },
  { soc: 24, voltage: 10.88, dod: 76, remainingWh: 181.4 },
  { soc: 23, voltage: 10.86, dod: 77, remainingWh: 173.9 },
  { soc: 22, voltage: 10.84, dod: 78, remainingWh: 166.3 },
  { soc: 21, voltage: 10.82, dod: 79, remainingWh: 158.8 },
  { soc: 20, voltage: 10.8, dod: 80, remainingWh: 151.2, note: "Recommended Cutoff (80% DoD)" },
  { soc: 19, voltage: 10.77, dod: 81, remainingWh: 143.6 },
  { soc: 18, voltage: 10.74, dod: 82, remainingWh: 136.1 },
  { soc: 17, voltage: 10.71, dod: 83, remainingWh: 128.5 },
  { soc: 16, voltage: 10.68, dod: 84, remainingWh: 121.0 },
  { soc: 15, voltage: 10.65, dod: 85, remainingWh: 113.4 },
  { soc: 14, voltage: 10.62, dod: 86, remainingWh: 105.8 },
  { soc: 13, voltage: 10.59, dod: 87, remainingWh: 98.3 },
  { soc: 12, voltage: 10.56, dod: 88, remainingWh: 90.7 },
  { soc: 11, voltage: 10.53, dod: 89, remainingWh: 83.2 },
  { soc: 10, voltage: 10.5, dod: 90, remainingWh: 75.6, note: "Critical" },
  { soc: 9, voltage: 10.35, dod: 91, remainingWh: 68.0 },
  { soc: 8, voltage: 10.2, dod: 92, remainingWh: 60.5 },
  { soc: 7, voltage: 10.05, dod: 93, remainingWh: 52.9 },
  { soc: 6, voltage: 9.9, dod: 94, remainingWh: 45.4 },
  { soc: 5, voltage: 9.75, dod: 95, remainingWh: 37.8 },
  { soc: 4, voltage: 9.6, dod: 96, remainingWh: 30.2 },
  { soc: 3, voltage: 9.45, dod: 97, remainingWh: 22.7 },
  { soc: 2, voltage: 9.3, dod: 98, remainingWh: 15.1 },
  { soc: 1, voltage: 9.15, dod: 99, remainingWh: 7.6 },
  { soc: 0, voltage: 9.0, dod: 100, remainingWh: 0.0, note: "Empty / Safe Cutoff (BMS cuts at 8.4V)" },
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
  const clamped = clampSoc(soc);
  // Integer SoC returns the saved table value (user-provided printed Wh).
  const rounded = Math.round(clamped);
  if (Math.abs(clamped - rounded) < 1e-9) {
    const row = SOC_TABLE.find((point) => point.soc === rounded);
    if (row) return row.remainingWh;
  }
  // Fractional SoC: linear on 756 Wh capacity basis, rounded to 0.01 Wh.
  const remainingWh = (clamped / 100) * SOC_TABLE_CAPACITY_WH;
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

import {
  BATTERY_CAPACITY_WH,
  BATTERY_RESERVE_WH,
  BATTERY_USABLE_WH,
} from "@/constants/battery";
import { remainingWhFromSoc } from "@/services/socTable";
import {
  DEFAULT_RECOMMENDATION_CONFIG,
} from "@/services/recommendation";

export type BatteryEnergyStatus =
  | "waiting"
  | "normal"
  | "warning"
  | "critical";

export interface BatteryEnergyInput {
  wattHours?: number | null;
  batteryLevel?: number | null;
  deviceOnline?: boolean | null;
  lastUpdated?: number | null;
  readingFresh?: boolean | null;
  now?: number;
}

export interface BatteryEnergySnapshot {
  status: BatteryEnergyStatus;
  totalWh: number;
  reserveWh: number;
  usableWh: number;
  usableCapacityWh: number;
  usablePercent: number;
  consumedWh: number;
}

export interface BatteryEnergyProjectionInput {
  snapshot: BatteryEnergySnapshot;
  currentLoadW?: number | null;
  solarInputW?: number | null;
}

export interface BatteryEnergyProjection {
  liveNetLoadW: number | null;
  projectedDrainWh: number;
  remainingAfterLoadWh: number;
  exceedsUsableEnergy: boolean;
}

// SOC-based thresholds: >20% is normal; <=20% is reserve/cutoff.
export const ENERGY_CUTOFF_SOC = 20;
export const ENERGY_RECOVERY_SOC = 21;

const clamp = (
  value: number,
  min: number,
  max: number,
) => Math.min(max, Math.max(min, value));

const toFinite = (
  value: number | null | undefined,
): number | null =>
  typeof value === "number" &&
  Number.isFinite(value)
    ? value
    : null;

export const deriveEnergyStatus = (
  usablePercent: number,
  socPercent?: number | null,
): Exclude<BatteryEnergyStatus, "waiting"> => {
  const soc =
    typeof socPercent === "number" &&
    Number.isFinite(socPercent)
      ? socPercent
      : null;

  // Primary rule: 20% SOC reserve floor.
  if (soc !== null) {
    return soc <= ENERGY_CUTOFF_SOC
      ? "critical"
      : "normal";
  }

  // Fallback when SOC is unavailable: no usable energy above reserve = cutoff.
  if (usablePercent <= 0) {
    return "critical";
  }

  return "normal";
};

export const computeBatteryEnergy = (
  input: BatteryEnergyInput,
): BatteryEnergySnapshot => {
  const now = input.now ?? Date.now();
  const lastUpdated = toFinite(input.lastUpdated);
  const wattHours = toFinite(input.wattHours);
  const batteryLevel = toFinite(input.batteryLevel);

  const isFresh =
    input.readingFresh === true
      ? true
      : input.readingFresh === false
        ? false
        : lastUpdated !== null &&
          now - lastUpdated <=
            DEFAULT_RECOMMENDATION_CONFIG.staleReadingMs;

  const isOnline =
    input.deviceOnline !== false;

  const hasSource =
    wattHours !== null || batteryLevel !== null;

  if (
    !isOnline ||
    !isFresh ||
    !hasSource
  ) {
    return {
      status: "waiting",
      totalWh: 0,
      reserveWh: BATTERY_RESERVE_WH,
      usableWh: 0,
      usableCapacityWh: BATTERY_USABLE_WH,
      usablePercent: 0,
      consumedWh: 0,
    };
  }

  const totalWh = clamp(
    wattHours ??
      remainingWhFromSoc(batteryLevel) ??
      0,
    0,
    BATTERY_CAPACITY_WH,
  );

  const usableWh = clamp(
    totalWh - BATTERY_RESERVE_WH,
    0,
    BATTERY_USABLE_WH,
  );

  const usablePercent = clamp(
    (usableWh / BATTERY_USABLE_WH) * 100,
    0,
    100,
  );

  return {
    status: deriveEnergyStatus(usablePercent, batteryLevel),
    totalWh,
    reserveWh: BATTERY_RESERVE_WH,
    usableWh,
    usableCapacityWh: BATTERY_USABLE_WH,
    usablePercent,
    consumedWh: BATTERY_USABLE_WH - usableWh,
  };
};

export const computeBatteryEnergyProjection = ({
  snapshot,
  currentLoadW,
  solarInputW,
}: BatteryEnergyProjectionInput): BatteryEnergyProjection => {
  const current = toFinite(currentLoadW);
  const solar = toFinite(solarInputW);

  if (
    snapshot.status === "waiting" ||
    current === null ||
    solar === null
  ) {
    return {
      liveNetLoadW: null,
      projectedDrainWh: 0,
      remainingAfterLoadWh: snapshot.usableWh,
      exceedsUsableEnergy: false,
    };
  }

  const liveNetLoadW = Math.max(0, current - solar);
  const projectedDrainWh = Math.min(
    liveNetLoadW,
    snapshot.usableWh,
  );
  const remainingAfterLoadWh = Math.max(
    0,
    snapshot.usableWh - projectedDrainWh,
  );

  return {
    liveNetLoadW,
    projectedDrainWh,
    remainingAfterLoadWh,
    exceedsUsableEnergy:
      liveNetLoadW > 0 &&
      liveNetLoadW >= snapshot.usableWh,
  };
};

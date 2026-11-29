import type { BatteryEnergySnapshot } from "@/services/batteryEnergy";
import {
  computeWattCap,
  DEFAULT_RECOMMENDATION_CONFIG,
} from "@/services/recommendation";

export type FlowNode = "pv" | "battery" | "load";

export interface SystemFlowMetricsInput {
  soc: number | null | undefined;
  loadW: number | null | undefined;
  solarW: number | null | undefined;
  usableWh: number;
  energyStatus: BatteryEnergySnapshot["status"];
  online: boolean;
}

export interface SystemFlowMetrics {
  online: boolean;
  safeMaxW: number;
  headroomW: number;
  advisoryW: number;
  cutoff: boolean;
  warning: boolean;
}

const toFinite = (
  value: number | null | undefined,
): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : null;

export const getSystemFlowMetrics = (
  input: SystemFlowMetricsInput,
): SystemFlowMetrics => {
  const soc = toFinite(input.soc);
  const loadW = Math.max(
    0,
    toFinite(input.loadW) ?? 0,
  );
  const solarW = Math.max(
    0,
    toFinite(input.solarW) ?? 0,
  );
  const offline =
    !input.online ||
    soc === null ||
    input.energyStatus === "waiting";

  if (offline) {
    return {
      online: false,
      safeMaxW: 0,
      headroomW: 0,
      advisoryW: 0,
      cutoff: false,
      warning: false,
    };
  }

  const cutoff =
    soc <= 20 || input.energyStatus === "critical";

  if (cutoff) {
    return {
      online: true,
      safeMaxW: 0,
      headroomW: 0,
      advisoryW: 0,
      cutoff: true,
      warning: false,
    };
  }

  const warning =
    soc <= 40 || input.energyStatus === "warning";

  const safeMaxW = Math.round(
    computeWattCap(
      soc,
      DEFAULT_RECOMMENDATION_CONFIG,
    ),
  );
  const headroomW = Math.max(
    0,
    safeMaxW - loadW,
  );
  const targetHours = warning ? 6 : 4;
  const advisoryTarget = Math.floor(
    input.usableWh / targetHours +
      solarW -
      loadW,
  );
  const advisoryW = Math.max(
    0,
    Math.min(
      headroomW,
      Number.isFinite(advisoryTarget)
        ? advisoryTarget
        : 0,
    ),
  );

  return {
    online: true,
    safeMaxW,
    headroomW,
    advisoryW,
    cutoff: false,
    warning,
  };
};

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

export type SystemAdvisorySeverity =
  | "critical"
  | "warning"
  | "info";

export type SystemAdvisoryKey =
  | "cutoff"
  | "batteryWarning"
  | "unlistedLoad"
  | "headroom"
  | "inverterGuidance";

export interface SystemAdvisory {
  key: SystemAdvisoryKey;
  severity: SystemAdvisorySeverity;
  titleKey: string;
  detailKey: string;
  params?: Record<string, string | number>;
  action: "reviewElectronics" | null;
}

export interface SystemAdvisoriesInput {
  metrics: SystemFlowMetrics;
  soc: number | null | undefined;
  loadW: number | null | undefined;
  selectedLoadW: number;
  usableWh: number;
  unlistedLoadDetected: boolean;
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

const severityRank: Record<
  SystemAdvisorySeverity,
  number
> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export const deriveSystemAdvisories = (
  input: SystemAdvisoriesInput,
): SystemAdvisory[] => {
  if (!input.metrics.online) {
    return [];
  }

  const advisories: SystemAdvisory[] = [];

  if (input.metrics.cutoff) {
    advisories.push({
      key: "cutoff",
      severity: "critical",
      titleKey: "systemAdvisory.cutoff.title",
      detailKey: "systemAdvisory.cutoff.body",
      action: "reviewElectronics",
    });
  } else {
    if (input.metrics.warning) {
      advisories.push({
        key: "batteryWarning",
        severity: "warning",
        titleKey:
          "systemAdvisory.batteryWarning.title",
        detailKey:
          "systemAdvisory.batteryWarning.body",
        params: {
          wh: Math.max(
            0,
            Math.round(input.usableWh),
          ),
        },
        action: "reviewElectronics",
      });
    }

    const measuredLoad = Math.max(
      0,
      toFinite(input.loadW) ?? 0,
    );
    const selectedLoad = Math.max(
      0,
      Number.isFinite(input.selectedLoadW)
        ? input.selectedLoadW
        : 0,
    );
    const deltaW = Math.max(
      0,
      measuredLoad - selectedLoad,
    );

    if (
      input.unlistedLoadDetected ||
      deltaW > 0
    ) {
      advisories.push({
        key: "unlistedLoad",
        severity: "warning",
        titleKey:
          "systemAdvisory.unlistedLoad.title",
        detailKey:
          "systemAdvisory.unlistedLoad.body",
        params: {
          watts: Math.round(
            deltaW > 0 ? deltaW : measuredLoad,
          ),
        },
        action: "reviewElectronics",
      });
    }

    if (input.metrics.headroomW <= 0) {
      advisories.push({
        key: "headroom",
        severity: "warning",
        titleKey: "systemAdvisory.headroom.title",
        detailKey: "systemAdvisory.headroom.body",
        params: {
          watts: Math.round(measuredLoad),
        },
        action: "reviewElectronics",
      });
    }
  }

  advisories.push({
    key: "inverterGuidance",
    severity: "info",
    titleKey:
      "systemAdvisory.inverterGuidance.title",
    detailKey:
      "systemAdvisory.inverterGuidance.body",
    action: null,
  });

  return advisories.sort(
    (a, b) =>
      severityRank[a.severity] -
      severityRank[b.severity],
  );
};

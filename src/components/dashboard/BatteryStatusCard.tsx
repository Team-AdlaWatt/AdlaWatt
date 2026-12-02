import React, { useMemo } from "react";

import MetricCardShell, {
  MetricCardRow,
} from "@/components/dashboard/MetricCardShell";
import { useAppColors } from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import {
  formatMetric,
  hasValue,
} from "@/utils/monitoringDisplay";

type BatteryStatusCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
};

export default function BatteryStatusCard({
  monitoring,
  online = false,
}: BatteryStatusCardProps) {
  const colors = useAppColors();

  const level = monitoring?.battery_level;

  const tone = useMemo(() => {
    if (!online) {
      return colors.textSecondary;
    }

    if (hasValue(level) && level <= 20) {
      return colors.error;
    }

    if (hasValue(level) && level <= 50) {
      return colors.warning;
    }

    return colors.bar.online;
  }, [colors, level, online]);

  const toneBackground = useMemo(() => {
    if (!online) {
      return colors.weather.overcast.bg;
    }

    if (hasValue(level) && level <= 20) {
      return colors.weather.red.bg;
    }

    if (hasValue(level) && level <= 50) {
      return colors.weather.yellow.bg;
    }

    return colors.weather.clear.bg;
  }, [colors, level, online]);

  return (
    <MetricCardShell
      icon="battery-full"
      title="Battery"
      value={formatMetric(level, "", { decimals: 0 })}
      unit="%"
      tone={tone}
      toneBackground={toneBackground}
    >
      <MetricCardRow
        label="Voltage"
        value={formatMetric(monitoring?.voltage, " V", {
          decimals: 2,
        })}
      />
      <MetricCardRow
        label="Status"
        value={monitoring?.battery_status ?? "--"}
        tone={tone}
      />
      <MetricCardRow
        label="Time left"
        value={monitoring?.time_remaining ?? "--"}
      />
    </MetricCardShell>
  );
}

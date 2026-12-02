import React, { useMemo } from "react";

import MetricCardShell, {
  MetricCardRow,
} from "@/components/dashboard/MetricCardShell";
import { useAppColors } from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import { formatMetric } from "@/utils/monitoringDisplay";

type PvCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
};

export default function PvCard({
  monitoring,
  online = false,
}: PvCardProps) {
  const colors = useAppColors();

  const tone = online
    ? colors.warning
    : colors.textSecondary;
  const toneBackground = online
    ? colors.weather.yellow.bg
    : colors.weather.overcast.bg;

  const rows = useMemo(
    () => ({
      voltage: formatMetric(
        monitoring?.solar_voltage,
        " V",
        { decimals: 1 },
      ),
      current: formatMetric(
        monitoring?.solar_current,
        " A",
        { decimals: 2 },
      ),
      status: monitoring?.solar_status ?? "--",
    }),
    [
      monitoring?.solar_current,
      monitoring?.solar_status,
      monitoring?.solar_voltage,
    ],
  );

  return (
    <MetricCardShell
      icon="sunny"
      title="PV"
      value={formatMetric(monitoring?.solar_input, "", {
        decimals: 0,
      })}
      unit="W"
      tone={tone}
      toneBackground={toneBackground}
    >
      <MetricCardRow label="Voltage" value={rows.voltage} />
      <MetricCardRow label="Current" value={rows.current} />
      <MetricCardRow
        label="Status"
        value={rows.status}
        tone={tone}
      />
    </MetricCardShell>
  );
}

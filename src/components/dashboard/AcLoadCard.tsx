import React from "react";

import MetricCardShell, {
  MetricCardRow,
} from "@/components/dashboard/MetricCardShell";
import { useAppColors } from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import { formatMetric } from "@/utils/monitoringDisplay";

type AcLoadCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
};

export default function AcLoadCard({
  monitoring,
  online = false,
}: AcLoadCardProps) {
  const colors = useAppColors();

  const tone = online
    ? colors.chart.orange
    : colors.textSecondary;
  const toneBackground = online
    ? colors.weather.orange.bg
    : colors.weather.overcast.bg;

  return (
    <MetricCardShell
      icon="flash"
      title="AC Load"
      value={formatMetric(
        monitoring?.current_load,
        "",
        { decimals: 0 },
      )}
      unit="W"
      tone={tone}
      toneBackground={toneBackground}
    >
      <MetricCardRow
        label="Energy"
        value={formatMetric(
          monitoring?.total_energy,
          " Wh",
          { decimals: 0 },
        )}
      />
      <MetricCardRow
        label="DoD"
        value={monitoring?.dod_status ?? "--"}
        tone={
          monitoring?.dod_status === "Unsafe"
            ? colors.error
            : undefined
        }
      />
      <MetricCardRow
        label="Reading"
        value={online ? "Live" : "Paused"}
        tone={tone}
      />
    </MetricCardShell>
  );
}

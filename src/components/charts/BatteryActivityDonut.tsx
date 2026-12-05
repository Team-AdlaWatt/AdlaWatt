import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";
import type { BatteryActivityKey, BatteryActivitySlice } from "@/services/analyticsService";

// ============================================================
// BATTERY ACTIVITY DONUT (prototype battery-card SVG port)
//
//   bg-white rounded-xl p-3 border (#E5DFC8), justify-around
//   svg 96x96 viewBox 0 0 100 100, r=36 stroke-width=14
//   base #E5484D; Charging #0B7A4B; Discharging #E59400;
//   Cycle #EA580C; circ = 2*PI*36; rotate(-90 50 50);
//   rotDis = -90 + chg/100*360; rotCyc = rotDis + dis/100*360
//   no center sample count/`samples`, legend text-[11px], swatch w-2.5 h-2.5 rounded-sm
// ============================================================

const CX = 50;
const CY = 50;
const R = 36;
const SW = 14;
const CIRC = 2 * Math.PI * R;

const COLORS: Record<BatteryActivityKey, string> = {
  charging: "#0B7A4B",
  discharging: "#E59400",
  cycle: "#EA580C",
  idle: "#E5484D",
};

const BASE = "#E5484D";
const BORDER = "#E5DFC8";

const pctOf = (slices: BatteryActivitySlice[], key: BatteryActivityKey, total: number): number => {
  if (total <= 0) return 0;
  return ((slices.find((s) => s.key === key)?.value ?? 0) / total) * 100;
};

export default function BatteryActivityDonut({ slices }: { slices: BatteryActivitySlice[] }) {
  const colors = useAppColors();
  const model = useMemo(() => {
    const total = slices.reduce((s, x) => s + (Number.isFinite(x.value) ? x.value : 0), 0);
    const chg = pctOf(slices, "charging", total);
    const dis = pctOf(slices, "discharging", total);
    const cyc = pctOf(slices, "cycle", total);

    const segChg = (chg / 100) * CIRC;
    const segDis = (dis / 100) * CIRC;
    const segCyc = (cyc / 100) * CIRC;

    const rotDis = -90 + (chg / 100) * 360;
    const rotCyc = rotDis + (dis / 100) * 360;

    const valueOf = (key: BatteryActivityKey) => slices.find((s) => s.key === key)?.value ?? 0;
    const pct = (key: BatteryActivityKey) => (total > 0 ? Math.round((valueOf(key) / total) * 100) : 0);

    return {
      total,
      segChg,
      segDis,
      segCyc,
      rotDis,
      rotCyc,
      chg: pct("charging"),
      dis: pct("discharging"),
      cyc: pct("cycle"),
      idle: pct("idle"),
    };
  }, [slices]);

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surface, borderColor: colors.dashboard.gridBorder }]}>
      <Svg width={96} height={96} viewBox="0 0 100 100">
        <Circle cx={CX} cy={CY} r={R} fill="none" stroke={BASE} strokeWidth={SW} />
        <Circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke={COLORS.charging}
          strokeWidth={SW}
          strokeDasharray={`${model.segChg.toFixed(1)} ${CIRC.toFixed(1)}`}
          transform={`rotate(-90 ${CX} ${CY})`}
        />
        <Circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke={COLORS.discharging}
          strokeWidth={SW}
          strokeDasharray={`${model.segDis.toFixed(1)} ${CIRC.toFixed(1)}`}
          transform={`rotate(${model.rotDis.toFixed(1)} ${CX} ${CY})`}
        />
        <Circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke={COLORS.cycle}
          strokeWidth={SW}
          strokeDasharray={`${model.segCyc.toFixed(1)} ${CIRC.toFixed(1)}`}
          transform={`rotate(${model.rotCyc.toFixed(1)} ${CX} ${CY})`}
        />

      </Svg>
      <View style={styles.legend}>
        <LegendRow color={COLORS.charging} label={`Charging (${model.chg}%)`} />
        <LegendRow color={COLORS.discharging} label={`Discharging (${model.dis}%)`} />
        <LegendRow color={COLORS.cycle} label={`Cycle (${model.cyc}%)`} />
        <LegendRow color={COLORS.idle} label={`Idle (${model.idle}%)`} />
      </View>
    </View>
  );
}

function LegendRow({ color, label }: { color: string; label: string }) {
  const colors = useAppColors();
  return (
    <View style={styles.legendRow}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <AppText style={[styles.legendText, { color: colors.text }]}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: "transparent",
    borderRadius: 12,
    borderWidth: 1,
    
    padding: 12,
  },
  legend: { gap: 4 },
  legendRow: { flexDirection: "row", alignItems: "center" },
  swatch: { width: 12, height: 12, borderRadius: 2, marginRight: 6 },
  legendText: { fontSize: 12 },
});

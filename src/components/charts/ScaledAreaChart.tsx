import React, { useEffect, useMemo, useRef } from "react";
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Svg, {
  Circle,
  Line,
  Polygon,
  Polyline,
  Text as SvgText,
} from "react-native-svg";

import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";
import { niceCeil } from "@/services/chartMath";

// ============================================================
// SCALED AREA CHART (prototype `buildScaledAreaChart` port)
//
// React Native SVG version of the HTML prototype chart:
//   white rounded-xl p-2 border (#E5DFC8)
//   viewBox 0 0 310 144, padL38 padR12 padT12 padB26
//   dashed #E5E7EB grid + #636E66 9px ticks
//   #CBD5E1 axes, <polygon> fill, <polyline> 2.4, r=3 dots
//   centered 10px legend + swatch
// Sizing follows dashboard cards (react-native-svg, no gifted-charts).
// ============================================================

const SVG_W = 310;
const SVG_H = 144;
const PAD_L = 38;
const PAD_R = PAD_L; // same right extra space as left
const PAD_T = 12;
const PAD_B = 26;
const MIN_PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;
// Min horizontal space per data point so gapless labels don't overlap.
const MIN_POINT_SPACING = 44;

const BORDER = "#E5DFC8";

export type ScaledAreaChartProps = {
  values: number[];
  labels: string[];
  /** Y-axis tick labels (top→bottom). Auto-computed when omitted. */
  ticks?: string[];
  /** Y-axis maximum. Auto-computed when omitted. */
  maxScale?: number;
  strokeColor?: string;
  fillColor?: string;
  legendLabel: string;
};

export default function ScaledAreaChart({
  values,
  labels,
  ticks,
  maxScale,
  strokeColor = "#0B7A4B",
  fillColor = "rgba(11, 122, 75, 0.14)",
  legendLabel,
}: ScaledAreaChartProps) {
  const colors = useAppColors();
  const grid = colors.dashboard.gridBorder;
  const axis = colors.border;
  const tick = colors.textSecondary;
  const surface = colors.surface;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const model = useMemo(() => {
    const safe = values.map((v) => (Number.isFinite(v) ? Math.max(0, v) : 0));
    const computedMax = maxScale ?? niceCeil(Math.max(1, ...safe, 1));
    const safeMax = computedMax > 0 ? computedMax : 1;
    const computedTicks =
      ticks ??
      [safeMax, safeMax * 0.75, safeMax * 0.5, safeMax * 0.25, 0].map((n) => trimNum(n));

    const count = safe.length;
    const plotW = Math.max(MIN_PLOT_W, (count - 1) * MIN_POINT_SPACING);
    const chartW = plotW + PAD_L + PAD_R;
    const coords = safe.map((v, i) => {
      const x = count === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (count - 1)) * plotW;
      const clamped = Math.min(safeMax, v);
      const y = PAD_T + PLOT_H - (clamped / safeMax) * PLOT_H;
      return { x, y };
    });

    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const baseY = PAD_T + PLOT_H;
    const lastX = coords.length ? coords[coords.length - 1].x.toFixed(1) : (PAD_L + plotW).toFixed(1);
    const areaPts = `${PAD_L},${baseY} ${linePts} ${lastX},${baseY}`;

    const gridLines = computedTicks.map((tLabel, idx) => {
      const y = PAD_T + (idx / Math.max(computedTicks.length - 1, 1)) * PLOT_H;
      // Vertical axis in Watts: append unit.
      return { y, label: `${tLabel} W`, key: `g-${idx}` };
    });

    const xCount = labels.length;
    const xLabels = labels.map((lbl, i) => ({
      x: xCount === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (xCount - 1)) * plotW,
      label: lbl,
      key: `x-${i}`,
    }));

    return { coords, linePts, areaPts, gridLines, xLabels, baseY, chartW };
  }, [values, labels, ticks, maxScale]);

  // default scroll position = END (right side, newest); not left
  useEffect(() => { scrollRef.current?.scrollToEnd({ animated: false }); }, [model.chartW, model.xLabels.length]);

  return (
    <View style={[styles.wrap, { backgroundColor: surface, borderColor: grid }]}>
      <View style={styles.row}>
      <YAxis gridLines={model.gridLines} axis={axis} tick={tick} surface={surface} />
      {/* pinned vertical W axis on the LEFT; only X + graph scroll */}
      <ScrollView
        ref={scrollRef}
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        // newest date/day on the RIGHT; show latest (scroll to end), scroll LEFT for older
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 2 }}
      >
      <Svg width={model.chartW} height={SVG_H} viewBox={`0 0 ${model.chartW} ${SVG_H}`}>
        {/* dashed grid + y ticks */}
        {model.gridLines.map((g) => (
          <React.Fragment key={g.key}>
            <Line
              x1={PAD_L}
              y1={g.y}
              x2={model.chartW - PAD_R}
              y2={g.y}
              stroke={grid}
              strokeWidth={1}
              strokeDasharray="3,3"
            />
          </React.Fragment>
        ))}

        {/* axes */}
        <Line x1={PAD_L} y1={PAD_T + PLOT_H} x2={model.chartW - PAD_R} y2={PAD_T + PLOT_H} stroke={axis} strokeWidth={1} />

        {/* area + line + dots */}
        <Polygon points={model.areaPts} fill={fillColor} />
        <Polyline
          points={model.linePts}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
        {model.coords.map((c, i) => (
          <Circle key={`d-${i}`} cx={c.x} cy={c.y} r={3} fill={strokeColor} stroke={surface} strokeWidth={1.2} />
        ))}

        {/* x labels */}
        {model.xLabels.map((x) => (
          <SvgText key={x.key} x={x.x} y={SVG_H - 7} textAnchor="middle" fontSize={12} fontWeight="600" fill={tick}>
            {x.label}
          </SvgText>
        ))}
      </Svg>
      </ScrollView>
      {/* pinned vertical W axis; only X + graph scroll */}
      </View>

      {/* legend */}
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: strokeColor }]} />
        <AppText style={[styles.legendText, { color: strokeColor }]} numberOfLines={1}>
          {legendLabel}
        </AppText>
      </View>
    </View>
  );
}


// Pinned vertical W axis (does NOT scroll horizontally).
function YAxis({ gridLines, axis, tick, surface }: {
  gridLines: { y: number; label: string; key: string }[];
  axis: string;
  tick: string;
  surface: string;
}) {
  return (
    <Svg width={PAD_L} height={SVG_H} viewBox={`0 0 ${PAD_L} ${SVG_H}`} style={styles.yAxis}>
      {gridLines.map((g) => (
        <React.Fragment key={g.key}>
          <SvgText x={PAD_L - 5} y={g.y + 3} textAnchor="end" fontSize={12} fontWeight="600" fill={tick}>
            {g.label}
          </SvgText>
        </React.Fragment>
      ))}
      <Line x1={PAD_L - 1} y1={PAD_T} x2={PAD_L - 1} y2={PAD_T + PLOT_H} stroke={axis} strokeWidth={1} />
    </Svg>
  );
}

function trimNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 100) / 100;
  return `${r}`;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  yAxis: { flexShrink: 0, backgroundColor: "transparent" },
  scroll: { flex: 1 },
  wrap: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 8,
  },
  legend: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 2 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { fontSize: 12, fontWeight: "600" },
});

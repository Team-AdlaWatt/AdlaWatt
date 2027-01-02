import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Line,
  Polygon,
  Polyline,
  Text as SvgText,
} from "react-native-svg";

import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";
import { buildWattAxis } from "@/services/chartMath";

// ============================================================
// SCALED AREA CHART
//
// Dashboard-styled area chart. The vertical W axis scales to the
// highest observed value (nice step, padded top) so real peaks are
// never clipped by a fixed ceiling. The full series fits inside the
// card width (no horizontal scroll); x labels are thinned when dense.
// ============================================================

const SVG_H = 144;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 26;
const PLOT_H = SVG_H - PAD_T - PAD_B;
const MIN_LABEL_GAP = 52;

export type ScaledAreaChartProps = {
  values: number[];
  labels: string[];
  /** Y-axis tick labels (top->bottom). Auto-computed when omitted. */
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
  const tickColor = colors.textSecondary;
  const surface = colors.surface;
  const [chartW, setChartW] = useState(0);
  const hasPlottableData = values.some((value) =>
    Number.isFinite(value),
  );

  const model = useMemo(() => {
    const safe = values.map((v) =>
      Number.isFinite(v) ? Math.max(0, v) : 0,
    );
    const observedMax = safe.reduce(
      (m, v) => (v > m ? v : m),
      0,
    );

    const auto = buildWattAxis(observedMax);
    const computedMax =
      typeof maxScale === "number" && maxScale > 0
        ? maxScale
        : auto.maxScale;
    const safeMax = computedMax > 0 ? computedMax : 1;
    const computedTicks = ticks ?? auto.ticks;

    const padL = Math.max(
      38,
      Math.max(
        ...computedTicks.map((t) => `${t} W`.length),
        1,
      ) *
        7 +
        10,
    );
    const plotW = Math.max(1, chartW - padL - PAD_R);
    const count = safe.length;

    const coords = safe.map((v, i) => {
      const x =
        count === 1
          ? padL + plotW / 2
          : padL + (i / (count - 1)) * plotW;
      const clamped = Math.min(safeMax, v);
      const y =
        PAD_T + PLOT_H - (clamped / safeMax) * PLOT_H;
      return { x, y };
    });

    const linePts = coords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const baseY = PAD_T + PLOT_H;
    const lastX = coords.length
      ? coords[coords.length - 1].x.toFixed(1)
      : (padL + plotW).toFixed(1);
    const areaPts = `${padL},${baseY} ${linePts} ${lastX},${baseY}`;

    const gridLines = computedTicks.map((tLabel, idx) => {
      const y =
        PAD_T +
        (idx / Math.max(computedTicks.length - 1, 1)) *
          PLOT_H;
      return {
        y,
        label: `${tLabel} W`,
        key: `g-${idx}-${tLabel}`,
      };
    });

    const labelEvery =
      count <= 1
        ? 1
        : Math.max(
            1,
            Math.ceil((count * MIN_LABEL_GAP) / plotW),
          );
    const xLabels = labels
      .map((lbl, i) => {
        const show =
          i === 0 || i === count - 1 || i % labelEvery === 0;
        if (!show) return null;
        const x =
          count === 1
            ? padL + plotW / 2
            : padL + (i / (count - 1)) * plotW;
        const anchor: "start" | "middle" | "end" =
          count === 1
            ? "middle"
            : i === 0
              ? "start"
              : i === count - 1
                ? "end"
                : "middle";
        return { x, label: lbl, key: `x-${i}`, anchor };
      })
      .filter(
        (
          v,
        ): v is {
          x: number;
          label: string;
          key: string;
          anchor: "start" | "middle" | "end";
        } => v !== null,
      );

    return { coords, linePts, areaPts, gridLines, xLabels, padL };
  }, [values, labels, ticks, maxScale, chartW]);

  if (!hasPlottableData) {
    return (
      <View
        style={[
          styles.wrap,
          { backgroundColor: surface, borderColor: grid },
        ]}
      >
        <View style={styles.emptyWrap}>
          <AppText
            variant="caption"
            style={[styles.emptyText, { color: colors.textSecondary }]}
          >
            No chart data in this range.
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: surface, borderColor: grid },
      ]}
    >
      <View
        style={styles.plot}
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && w !== chartW) setChartW(w);
        }}
      >
        {chartW > 0 ? (
          <Svg
            width={chartW}
            height={SVG_H}
            viewBox={`0 0 ${chartW} ${SVG_H}`}
          >
            {model.gridLines.map((g) => (
              <React.Fragment key={g.key}>
                <Line
                  x1={model.padL}
                  y1={g.y}
                  x2={chartW - PAD_R}
                  y2={g.y}
                  stroke={grid}
                  strokeWidth={1}
                  strokeDasharray="3,3"
                />
                <SvgText
                  x={model.padL - 6}
                  y={g.y + 3}
                  textAnchor="end"
                  fontSize={12}
                  fontWeight="600"
                  fill={tickColor}
                >
                  {g.label}
                </SvgText>
              </React.Fragment>
            ))}

            <Line
              x1={model.padL}
              y1={PAD_T}
              x2={model.padL}
              y2={PAD_T + PLOT_H}
              stroke={axis}
              strokeWidth={1}
            />
            <Line
              x1={model.padL}
              y1={PAD_T + PLOT_H}
              x2={chartW - PAD_R}
              y2={PAD_T + PLOT_H}
              stroke={axis}
              strokeWidth={1}
            />

            <Polygon points={model.areaPts} fill={fillColor} />
            <Polyline
              points={model.linePts}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            {model.coords.map((c, i) => (
              <Circle
                key={`d-${i}`}
                cx={c.x}
                cy={c.y}
                r={3}
                fill={strokeColor}
                stroke={surface}
                strokeWidth={1.2}
              />
            ))}

            {model.xLabels.map((x) => (
              <SvgText
                key={x.key}
                x={x.x}
                y={SVG_H - 7}
                textAnchor={x.anchor}
                fontSize={12}
                fontWeight="600"
                fill={tickColor}
              >
                {x.label}
              </SvgText>
            ))}
          </Svg>
        ) : (
          <View style={{ height: SVG_H }} />
        )}
      </View>

      <View style={styles.legend}>
        <View
          style={[styles.swatch, { backgroundColor: strokeColor }]}
        />
        <AppText
          style={[styles.legendText, { color: strokeColor }]}
          numberOfLines={1}
        >
          {legendLabel}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5DFC8",
    padding: 8,
    overflow: "hidden",
  },
  plot: {
    width: "100%",
  },
  emptyWrap: {
    minHeight: 120,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  emptyText: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 2,
  },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { fontSize: 12, fontWeight: "600" },
});

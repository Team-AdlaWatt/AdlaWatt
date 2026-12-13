import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { LineChart } from "react-native-gifted-charts";

import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";
import { useTypography } from "@/hooks/useTypography";
import { getScale, useChartColors, type WattScale } from "@/services/chartMath";

/* ============================================================
   PEAK WATT LINE CHART (Solar Yield / Load Consumption)

   Straight (never curved) line of the highest watts per
   period. The W axis is FIXED outside the scroll -- only the
   points + date labels scroll sideways, opening at the latest
   date. Spacing is a fixed 70px per point so labels/points can
   never overlap on a small screen. A null value (period with
   no data) keeps its space/label but draws no point marker;
   neighboring real points stay connected by a straight line
   across the gap (never via 0). A real 0 draws at 0.

   Do NOT wrap this component in a horizontal ScrollView: the
   gifted-charts ScrollView owns the horizontal scroll so the
   Y axis stays still.
   ============================================================ */

export const PEAK_POINT_SPACING = 70;
const CHART_H = 190;
const Y_AXIS_W = 44;

export interface PeakChartPoint {
  label: string;
  /** Peak watts, or null when the period has no data (gap). */
  value: number | null;
}

export type PeakChartStatus = "loading" | "ready" | "error";

/**
 * Map points to gifted-charts data, preserving gaps: null becomes
 * an undefined value with the data point hidden. The chart then
 * interpolates the straight line across the gap
 * (`interpolateMissingValues`) — connected points, no marker and
 * never a false 0 at gap positions.
 */
export function toPeakChartData(points: PeakChartPoint[]) {
  return points.map((p) =>
    p.value === null
      ? { value: undefined, label: p.label, hideDataPoint: true }
      : { value: p.value, label: p.label },
  );
}

/**
 * Everything the chart needs from the raw points, computed in
 * one pure/testable place: gifted data (gaps preserved), the
 * fixed vertical scale from THIS graph's own highest point
 * (`getScale`), and whether any point exists at all.
 */
export function preparePeakChart(points: PeakChartPoint[]): {
  data: ReturnType<typeof toPeakChartData>;
  scale: WattScale;
  observedMax: number;
  hasData: boolean;
} {
  const observedMax = points.reduce<number>(
    (m, p) => (p.value !== null && p.value > m ? p.value : m),
    0,
  );
  return {
    data: toPeakChartData(points),
    scale: getScale(observedMax),
    observedMax,
    hasData: points.some((p) => p.value !== null),
  };
}

function formatAxisTick(label: string): string {
  const n = Number(label);
  if (!Number.isFinite(n)) return label;
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}W` : `${rounded}W`;
}

export interface PeakWattLineChartProps {
  points: PeakChartPoint[];
  color: string;
  legendLabel: string;
  /** Changes remount the chart (and re-open at the latest date). */
  seriesKey: string;
  status: PeakChartStatus;
  errorMessage?: string;
  onRetry?: () => void;
}

export default function PeakWattLineChart({
  points,
  color,
  legendLabel,
  seriesKey,
  status,
  errorMessage,
  onRetry,
}: PeakWattLineChartProps) {
  const colors = useAppColors();
  const chartColors = useChartColors();
  const { family } = useTypography();
  const [boxW, setBoxW] = useState(0);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const onLayout = (e: LayoutChangeEvent) =>
    setBoxW(e.nativeEvent.layout.width);

  const prepared = useMemo(() => preparePeakChart(points), [points]);
  const { data, scale: axis, hasData } = prepared;

  // Open at the latest date.
  useEffect(() => {
    if (status !== "ready" || !hasData || boxW <= 0) return;
    const first = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: false });
    }, 300);
    const second = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: false });
    }, 1000);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
    };
  }, [status, hasData, boxW, seriesKey, data.length]);

  const chartW = Math.max(boxW - Y_AXIS_W - 2, 120);

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: colors.surface, borderColor: colors.dashboard.gridBorder },
      ]}
    >
      <View style={styles.plot} onLayout={onLayout}>
        {status === "loading" ? (
          <View style={[styles.stateBox, { height: CHART_H }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <AppText style={[styles.stateText, { color: colors.textSecondary }]}>
              Loading chart…
            </AppText>
          </View>
        ) : status === "error" ? (
          <View style={[styles.stateBox, { height: CHART_H }]}>
            <AppText
              style={[styles.stateText, { color: colors.textSecondary }]}
              accessibilityRole="alert"
            >
              {errorMessage || "Couldn't load chart data."}
            </AppText>
            {onRetry ? (
              <Pressable
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel="Retry loading chart"
                style={[styles.retryBtn, { backgroundColor: colors.primary }]}
              >
                <AppText style={styles.retryText}>Retry</AppText>
              </Pressable>
            ) : null}
          </View>
        ) : !hasData ? (
          <View style={[styles.stateBox, { height: CHART_H }]}>
            <AppText
              style={[styles.stateText, { color: colors.textSecondary }]}
              accessibilityRole="text"
            >
              No data yet
            </AppText>
          </View>
        ) : boxW > 0 ? (
          <LineChart
            key={seriesKey}
            data={data}
            scrollRef={scrollRef}
            height={CHART_H}
            width={chartW}
            overflowTop={8}
            curved={false}
            interpolateMissingValues
            showDataPointsForMissingValues={false}
            extrapolateMissingValues={false}
            color={color}
            thickness={2}
            maxValue={axis.maxValue}
            stepValue={axis.stepValue}
            noOfSections={axis.noOfSections}
            yAxisLabelWidth={Y_AXIS_W}
            formatYLabel={formatAxisTick}
            yAxisThickness={0}
            yAxisTextStyle={{
              fontSize: 11,
              fontFamily: family,
              color: chartColors.axisLabel,
            }}
            xAxisColor={chartColors.grid}
            xAxisLabelTextStyle={{
              fontSize: 11,
              fontFamily: family,
              color: chartColors.axisLabel,
            }}
            xAxisLabelsHeight={18}
            rulesType="solid"
            rulesColor={chartColors.grid}
            rulesThickness={1}
            showVerticalLines={false}
            dataPointsColor={color}
            dataPointsRadius={3}
            spacing={PEAK_POINT_SPACING}
            initialSpacing={24}
            endSpacing={24}
            showScrollIndicator={false}
            scrollToEnd
            scrollAnimation={false}
          />
        ) : (
          <View style={{ height: CHART_H }} />
        )}
      </View>

      <View
        style={styles.legend}
        accessibilityRole="text"
        accessibilityLabel={legendLabel}
      >
        <View style={[styles.swatch, { backgroundColor: color }]} />
        <AppText
          style={[styles.legendText, { color }]}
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
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
    overflow: "hidden",
  },
  plot: {
    width: "100%",
  },
  stateBox: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  stateText: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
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

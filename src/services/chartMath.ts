import { useMemo } from "react";

import { Colors } from "@/constants/colors";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

/* ============================================================
   SHARED CHART CONSTANTS / COLORS
   Plain data helpers only so charts work on native
   and web with zero engine loading.
   Series colors are frozen classification; grid/axis
   neutrals follow the active theme via useChartColors.
   ============================================================ */

export const CHART_COLORS = {
  green: Colors.light.primary,
  red: Colors.light.error,
  yellow: Colors.light.warning,
  orange: Colors.light.chart.orange,
  grid: Colors.light.chart.grid,
  axisLabel: Colors.light.chart.axisLabel,
  muted: Colors.light.border,
} as const;

export function useChartColors() {
  const colors = useAppColors();

  return useMemo(
    () => getChartColors(colors),
    [colors],
  );
}

export const getChartColors = (
  colors: AppColors,
) => ({
  green: colors.primary,
  red: colors.error,
  yellow: colors.warning,
  orange: colors.chart.orange,
  grid: colors.chart.grid,
  axisLabel: colors.chart.axisLabel,
  muted: colors.border,
});

export const CHART_HEIGHT = 240;

/* ============================================================
   DATA HELPERS
   ============================================================ */

export function clampPercent(
  value: number,
): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(
    0,
    Math.min(100, value),
  );
}

/*
 * Round a chart maximum up to a clean 1/2/2.5/5/10 step so
 * dynamic (watts, hours) Y axes end on readable gridlines.
 * Non-positive input yields 1 to keep the axis valid.
 */
export function niceCeil(
  value: number,
): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 1;
  }

  const magnitude = Math.pow(
    10,
    Math.floor(Math.log10(value)),
  );

  const normalized = value / magnitude;

  const step =
    normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 2.5
          ? 2.5
          : normalized <= 5
            ? 5
            : 10;

  return step * magnitude;
}

function niceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 1;
  }

  const magnitude = Math.pow(
    10,
    Math.floor(Math.log10(value)),
  );
  const normalized = value / magnitude;
  const step =
    normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 2.5
          ? 2.5
          : normalized <= 5
            ? 5
            : 10;

  return step * magnitude;
}

/**
 * Build a readable watts axis from observed values.
 * - Top is padded to a nice step above the real max.
 * - Ticks descend to 0 (inclusive), so the axis always re-scales
 *   when a new peak arrives.
 * - Empty/zero series falls back to 0..10 W.
 */
export function buildWattAxis(
  maxWatts: number,
): { maxScale: number; ticks: string[] } {
  const safeMax =
    Number.isFinite(maxWatts) && maxWatts > 0
      ? maxWatts
      : 0;

  if (safeMax === 0) {
    return {
      maxScale: 10,
      ticks: ["10", "8", "6", "4", "2", "0"],
    };
  }

  // Target ~6 intervals so a 54 W peak becomes 0..60 by 10s.
  const step = niceStep(safeMax / 6);
  const maxScale = Math.max(
    step,
    Math.ceil(safeMax / step - 1e-9) * step,
  );

  const ticks: string[] = [];
  for (let v = maxScale; v >= -step / 2; v -= step) {
    const rounded = Math.round((v + Number.EPSILON) * 100) / 100;
    ticks.push(`${rounded}`);
  }

  // Ensure 0 is the final tick.
  if (ticks[ticks.length - 1] !== "0") {
    ticks.push("0");
  }

  return { maxScale, ticks };
}

/* ============================================================
   PEAK-WATT SCALE (Solar Yield / Load Consumption cards)

   The vertical axis top is the next clean number above the
   highest reading in that graph (each graph scales on its
   own max):
     4.2 W -> 5 W, 18 W -> 20 W, 50.21 W -> 60 W, 132 W -> 150 W
   Tiers are explicit so the top moves in clean increments
   (…150, 180, 200…) instead of leaping (the old step-based
   axis jumped 150 -> 200 as soon as the peak passed 150).
   ============================================================ */

export interface WattScale {
  /** Top of the axis (W). */
  maxValue: number;
  /** Distance between tick labels (W). */
  stepValue: number;
  noOfSections: number;
  /** Tick labels, top -> bottom (plain numbers, no unit). */
  ticks: string[];
}

// [highest reading in tier, axis top, tick step, sections]
const PEAK_SCALE_TIERS: readonly (readonly [number, number, number, number])[] = [
  [5, 5, 1, 5],
  [10, 10, 2, 5],
  [20, 20, 5, 4],
  [30, 30, 5, 6],
  [40, 40, 10, 4],
  [50, 50, 10, 5],
  [60, 60, 10, 6],
  [80, 80, 20, 4],
  [100, 100, 20, 5],
  [120, 120, 20, 6],
  [150, 150, 25, 6],
  [180, 180, 30, 6],
  [200, 200, 40, 5],
  [250, 250, 50, 5],
  [300, 300, 50, 6],
  [400, 400, 80, 5],
  [500, 500, 100, 5],
  [600, 600, 100, 6],
  [750, 750, 150, 5],
  [1000, 1000, 200, 5],
];

function scaleFromTier(
  top: number,
  step: number,
  sections: number,
): WattScale {
  const ticks: string[] = [];
  for (let i = 0; i <= sections; i += 1) {
    const v = Math.round((top - i * step) * 100) / 100;
    ticks.push(`${v}`);
  }
  return { maxValue: top, stepValue: step, noOfSections: sections, ticks };
}

/**
 * Responsive scale for a peak-watts graph: `maxValue` is the
 * clean axis top just above `maxWatts`, `stepValue` the clean
 * tick distance. Empty/zero falls back to a 0..10 W axis.
 */
export function getScale(maxWatts: number): WattScale {
  const safe =
    Number.isFinite(maxWatts) && maxWatts > 0 ? maxWatts : 0;

  if (safe === 0) {
    return scaleFromTier(10, 2, 5);
  }

  if (safe <= 1000) {
    const tier =
      PEAK_SCALE_TIERS.find(([upper]) => safe <= upper) ??
      PEAK_SCALE_TIERS[PEAK_SCALE_TIERS.length - 1];
    return scaleFromTier(tier[1], tier[2], tier[3]);
  }

  // Above 1000 W: reuse the same tiers scaled by a power of 10.
  const factor = Math.pow(10, Math.ceil(Math.log10(safe / 1000)));
  const scaled = safe / factor;
  const tier =
    PEAK_SCALE_TIERS.find(([upper]) => scaled <= upper) ??
    PEAK_SCALE_TIERS[PEAK_SCALE_TIERS.length - 1];
  return scaleFromTier(tier[1] * factor, tier[2] * factor, tier[3]);
}

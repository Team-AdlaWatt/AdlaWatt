import { useMemo } from "react";
import {
  StyleSheet,
  View,
} from "react-native";
import {
  PieChart,
} from "react-native-gifted-charts";
import {
  useChartColors,
} from "@/services/chartMath";
import { useTypography } from "@/hooks/useTypography";
import { useAppColors } from "@/hooks/useAppColors";
import AppText from "@/components/ui/AppText";
import type {
  BatteryActivityKey,
  BatteryActivitySlice,
} from "@/services/analyticsService";

/* ============================================================
   CONSTANTS
   ============================================================ */

const DONUT_RADIUS = 85;
const DONUT_INNER_RADIUS = 55;

/* ============================================================
   SMALL UI PIECES
   ============================================================ */

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={styles.stat}>
      <AppText
        variant="caption"
        style={styles.statLabel}
      >
        {label}
      </AppText>

      <AppText
        variant="heading"
        style={[styles.statValue, { color }]}
      >
        {value}
      </AppText>
    </View>
  );
}

/* ============================================================
   BATTERY ACTIVITY DONUT
   Charging = green, Discharging = yellow, Pass-Through = orange,
   Idle = red (error). No blue anywhere: every slice sets an
   explicit color. Stats carry labels and %, no center
   samples/count; color is never the only indicator.
   Yellow slice never hosts white text (dark ink only).
   ============================================================ */

const SLICE_ORDER: BatteryActivityKey[] =
  [
    "charging",
    "discharging",
    "pass-through",
    "idle",
  ];

export default function BatteryActivityChart({
  slices,
}: {
  slices: BatteryActivitySlice[];
}) {
  const { family } = useTypography();
  const chartColors = useChartColors();
  const colors = useAppColors();

  const byKey = useMemo(() => {
    const map = new Map<
      BatteryActivityKey,
      BatteryActivitySlice
    >();

    slices.forEach((slice) => {
      map.set(slice.key, slice);
    });

    return map;
  }, [slices]);

  const ordered = useMemo(
    () =>
      SLICE_ORDER.map(
        (key) =>
          byKey.get(key) ?? {
            key,
            label:
              key === "charging"
                ? "Charging"
                : key === "discharging"
                  ? "Discharging"
                  : key === "pass-through"
                    ? "Pass-Through"
                    : "Idle",
            value: 0,
            percent: 0,
          },
      ),
    [byKey],
  );

  const total = useMemo(
    () =>
      ordered.reduce(
        (sum, slice) => sum + slice.value,
        0,
      ),
    [ordered],
  );

  const isEmpty = total <= 0;

  // Light keeps the library's default white. Dark uses #252525,
  // the opaque composite of glassDark.white (8% white) over
  // background #121212, so the disc matches the card exactly.
  const holeColor = colors.isDark ? "#252525" : "white";

  // No blue.
  const sliceColors = useMemo(
    () => ({
      charging: chartColors.green,
      discharging: chartColors.yellow,
      "pass-through": chartColors.orange,
      idle: chartColors.red,
    }),
    [chartColors],
  );

  const pieData = useMemo(() => {
    if (isEmpty) {
      return [
        {
          value: 1,
          color: chartColors.muted,
        },
      ];
    }

    return ordered
      .filter(
        (slice) => slice.value > 0,
      )
      .map((slice) => ({
        value: slice.value,
        color: sliceColors[slice.key],
      }));
  }, [
    ordered,
    isEmpty,
    sliceColors,
    chartColors,
  ]);

  const charging = ordered[0];
  const discharging = ordered[1];
  const passThrough = ordered[2];
  const idle = ordered[3];

  return (
    <View style={styles.container}>
      {/* Stats: one % per slice; no total count inside pie. */}
      <View style={styles.statsRow}>
        <Stat
          label="Charging"
          value={
            isEmpty
              ? "-"
              : `${charging.percent}%`
          }
          color={colors.text}
        />

        <Stat
          label="Discharging"
          value={
            isEmpty
              ? "-"
              : `${discharging.percent}%`
          }
          color={colors.text}
        />

        <Stat
          label="Pass-Through"
          value={
            isEmpty
              ? "-"
              : `${passThrough.percent}%`
          }
          color={colors.text}
        />

        <Stat
          label="Idle"
          value={
            isEmpty
              ? "-"
              : `${idle.percent}%`
          }
          color={colors.text}
        />
      </View>

      {/* No center samples/count; slices carry no inner text. */}
      <View style={styles.donutWrap}>
        <PieChart
          data={pieData}
          donut
          radius={DONUT_RADIUS}
          innerRadius={DONUT_INNER_RADIUS}
          strokeWidth={2}
          strokeColor={colors.background}
          backgroundColor="transparent"
          innerCircleColor={holeColor}
          showText={false}
          isAnimated
        />
      </View>

      {isEmpty ? (
        <AppText
          variant="caption"
          style={styles.emptyNote}
        >
          No samples in this range —
          connect the device to record
          battery status.
        </AppText>
      ) : null}

      {/* Legend: color + text so meaning never depends
          on color alone. Font family follows Preferences. */}
      <View
        style={styles.legend}
        accessibilityRole="text"
        accessibilityLabel="Legend: green charging, yellow discharging, red idle"
      >
        {ordered.map((slice) => (
          <View
            key={slice.key}
            style={styles.legendItem}
          >
            <View
              style={[
                styles.legendSwatch,
                {
                  backgroundColor:
                    sliceColors[
                      slice.key
                    ],
                },
              ]}
            />

            <AppText
              variant="caption"
              style={[
                styles.legendText,
                { fontFamily: family },
              ]}
            >
              {slice.label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ============================================================
   STYLES
   ============================================================ */

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },

  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  stat: {
    flex: 1,
    alignItems: "center",
  },

  statLabel: {
    fontSize: 12,
    textAlign: "center",
  },

  statValue: {
    fontSize: 20,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },

  donutWrap: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
  },

  emptyNote: {
    marginTop: 8,
    textAlign: "center",
  },

  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    gap: 14,
    marginTop: 12,
  },

  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  legendSwatch: {
    width: 18,
    height: 10,
    borderRadius: 2,
  },

  legendText: {
    fontSize: 12,
  },
});

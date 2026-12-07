import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import AppText from "@/components/ui/AppText";
import { INVERTER_IDLE_W } from "@/constants/battery";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import { formatMetric } from "@/utils/monitoringDisplay";

type AcLoadCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
  highlighted?: boolean;
  usableWh?: number;
  cutoff?: boolean;
  electronicsCount?: number;
  onView?: () => void;
  style?: StyleProp<ViewStyle>;
};

const m = (
  value: number | null | undefined,
  unit = "",
  options?: { decimals?: number },
): string => {
  const s = formatMetric(value, unit, options);
  return s === "--" ? "—" : s;
};

function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0m";
  if (hours >= 99) return "99h+";
  const h = Math.floor(hours);
  const min = Math.round((hours - h) * 60);
  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}

export default function AcLoadCard({
  monitoring,
  online = false,
  highlighted = false,
  usableWh = 0,
  cutoff: cutoffProp,
  electronicsCount = 0,
  onView,
  style,
}: AcLoadCardProps) {
  const colors = useAppColors();
  const d = colors.dashboard;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [pulse] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => {
      if (mounted) setReduceMotion(Boolean(v));
    });
    const sub = AccessibilityInfo.addEventListener?.(
      "reduceMotionChanged",
      (v) => setReduceMotion(Boolean(v)),
    );
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);

  const hasCurrentLoad =
    typeof monitoring?.current_load === "number" &&
    Number.isFinite(monitoring.current_load);
  const hasSolarInput =
    typeof monitoring?.solar_input === "number" &&
    Number.isFinite(monitoring.solar_input);
  const hasBatteryLevel =
    typeof monitoring?.battery_level === "number" &&
    Number.isFinite(monitoring.battery_level);

  const loadW = hasCurrentLoad
    ? Math.max(0, monitoring.current_load ?? 0)
    : 0;
  const solarW = hasSolarInput
    ? Math.max(0, monitoring.solar_input ?? 0)
    : 0;
  const pct = hasBatteryLevel
    ? monitoring.battery_level ?? 0
    : 0;
  const cutoff =
    cutoffProp ??
    (online && hasBatteryLevel && pct <= 20);

  const shouldAnimate = online && loadW > 0 && !reduceMotion;
  useEffect(() => {
    pulse.stopAnimation();
    if (shouldAnimate) {
      pulse.setValue(1);
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.45, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ).start();
    } else {
      pulse.setValue(1);
    }
  }, [shouldAnimate, pulse]);

  const netDrain = Math.max(0, loadW - solarW);
  const estHoursLeft = !online
    ? "—"
    : cutoff
      ? "Locked (Charge)"
      : !hasCurrentLoad
        ? "—"
        : loadW === 0
          ? "No load"
          : !hasSolarInput
            ? "—"
            : netDrain === 0
              ? "Charging!"
              : `${formatHours(usableWh / netDrain)} left`;

  const loadV = online ? (cutoff ? 0 : 220) : 0;
  const loadA = loadV > 0 ? loadW / loadV : 0;
  const inverterW = online && !cutoff ? INVERTER_IDLE_W : 0;
  const electronicsW = Math.max(0, Math.round(loadW - inverterW));

  const borderColor = highlighted ? d.cardBorderLoad : d.cardBorder;
  const hlStyle = highlighted
    ? {
        shadowColor: "#0B7A4B",
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.18,
        shadowRadius: 10,
        elevation: 6,
        transform: [{ scale: 1.03 }],
      }
    : null;

  return (
    <View
      style={[styles.card, { borderColor }, hlStyle, style]}
      accessibilityLabel={`AC Load Output. ${
        online && hasCurrentLoad
          ? Math.round(loadW) + " watts"
          : online
            ? "unknown watts"
            : "Offline"
      }`}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconChip, { backgroundColor: d.loadIconBg }]}>
            <Animated.View style={{ opacity: pulse }}>
              <Ionicons name="flash" size={22} color={d.loadIcon} />
            </Animated.View>
          </View>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText variant="caption" style={[styles.title, { color: d.cardBorder }]}>
                AC Load Output
              </AppText>
              {highlighted ? (
                <View style={[styles.highlightPill, { backgroundColor: d.loadHighlightPillBg }]}>
                  <AppText style={[styles.highlightPillText, { color: d.loadHighlightPillText }]}>Highlighted</AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.valueRow}>
              <AppText style={styles.value}>
                {online && hasCurrentLoad
                  ? `${Math.round(loadW)}`
                  : "—"}
              </AppText>
              <AppText style={[styles.unit, { color: d.metricLabel }]}> W </AppText>
              <AppText style={[styles.rate, { color: d.metricLabel }]}>• {estHoursLeft}</AppText>
            </View>
          </View>
        </View>
        <View style={[styles.outletPill, { backgroundColor: d.loadPillBg, borderColor: d.loadPillBorder }]}>
          <AppText numberOfLines={1} style={[styles.outletText, { color: d.loadPillText }]}>Outlet Sensor</AppText>
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: d.gridBorder }]}>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>AC Voltage</AppText>
          <AppText style={styles.gridValue}>{online ? `${loadV} V` : "—"}</AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>Load Current</AppText>
          <AppText style={styles.gridValue}>
                  {online && hasCurrentLoad
                    ? `${loadA.toFixed(2)} A`
                    : "—"}
                </AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>{online ? "Consumed" : "Last Used"}</AppText>
          <AppText style={styles.gridValue}>{m(monitoring?.total_energy, " Wh", { decimals: 1 })}</AppText>
        </View>
      </View>

      <View style={[styles.footer, { backgroundColor: d.loadFooterBg, borderColor: d.loadFooterBorder }]}>
        <AppText style={[styles.footerText, { color: colors.text }]}>
          Inverter: <AppText style={styles.footerBold}>{online ? `${inverterW}W` : "—"}</AppText> (Exempt idle) • Devices:{" "}
          <AppText style={styles.footerBold}>
            {online && hasCurrentLoad ? `${electronicsW}W` : "—"}
          </AppText>
        </AppText>
        {onView ? (
          <Pressable onPress={onView} hitSlop={8} style={styles.viewBtn} accessibilityRole="button" accessibilityLabel={`View ${electronicsCount} electronics`}>
            <AppText style={[styles.viewText, { color: d.cardBorder }]}>View ({electronicsCount})</AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 2,
      padding: 14,
      gap: 10,
      width: "100%",
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 8,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
    iconChip: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0 },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    title: { fontSize: 12, fontWeight: "800" },
    highlightPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
    highlightPillText: { fontSize: 9, fontWeight: "700" },
    valueRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap" },
    value: { fontSize: 18, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] },
    unit: { fontSize: 12, fontWeight: "600" },
    rate: { fontSize: 12, fontWeight: "600", flexShrink: 1 },
    outletPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, flexShrink: 0, maxWidth: "42%" },
    outletText: { fontSize: 10, fontWeight: "700" },
    grid: { flexDirection: "row", borderTopWidth: 1, paddingTop: 8, gap: 8 },
    gridCell: { flex: 1, alignItems: "center", minWidth: 0 },
    gridLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
    gridValue: { fontSize: 12, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"], textAlign: "center" },
    footer: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    footerText: { fontSize: 11, flex: 1, minWidth: 160 },
    footerBold: { fontWeight: "700" },
    viewBtn: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" },
    viewText: { fontSize: 11, fontWeight: "700", textDecorationLine: "underline" },
  });

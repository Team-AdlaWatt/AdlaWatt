import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import AppText from "@/components/ui/AppText";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import {
  formatMetric,
  formatTemperatureStatusLabel,
} from "@/utils/monitoringDisplay";

type PvCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
  highlighted?: boolean;
  style?: StyleProp<ViewStyle>;
};

const m = (
  value: number | null | undefined,
  unit = "",
  options?: { decimals?: number },
): string => {
  const s = formatMetric(value, unit, options);
  return s === "--" ? "-" : s;
};

export default function PvCard({
  monitoring,
  online = false,
  highlighted = false,
  style,
}: PvCardProps) {
  const colors = useAppColors();
  const d = colors.dashboard;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [spin] = useState(() => new Animated.Value(0));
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

  const live = online ? monitoring : null;
  const solarW = live?.solar_input ?? 0;
  const spinning = online && solarW > 0 && !reduceMotion;

  useEffect(() => {
    spin.stopAnimation();
    if (spinning) {
      spin.setValue(0);
      Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 9000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ).start();
    } else {
      spin.setValue(0);
    }
  }, [spinning, spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const status = online ? live?.solar_status ?? "-" : "-";
  const pillBg = online ? d.pvPillBg : d.batPillBgOffline;
  const pillText = online ? d.pvPillText : d.batPillTextOffline;
  const panelTemp = live?.solar_temperature;
  const panelTempStatus = live?.solar_temperature_status;
  const panelTempValid =
    panelTemp != null && Number.isFinite(panelTemp);
  const panelTempStatusLabel =
    online && panelTempStatus
      ? formatTemperatureStatusLabel(panelTempStatus)
      : "-";
  const panelTempValue =
    online && panelTempValid
      ? `${panelTemp.toFixed(1)} °C`
      : "-";
  const tempLabel = !online
    ? "-"
    : panelTempValid || panelTempStatus
      ? `${panelTempValue} • ${panelTempStatusLabel}`
      : "-";
  const renderedSolarInput = m(live?.solar_input, "", {
    decimals: 1,
  });
  const renderedSolarVoltage = m(live?.solar_voltage, " V", {
    decimals: 1,
  });
  const renderedSolarCurrent = m(live?.solar_current, " A", {
    decimals: 2,
  });
  const renderedSolarTimer =
    online && live?.solar_timer?.trim()
      ? live.solar_timer
      : "-";

  const borderColor = highlighted ? d.cardBorderPv : d.cardBorder;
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
      style={[
        styles.card,
        { borderColor },
        highlighted && { borderColor: d.cardBorderPv },
        hlStyle,
        style,
      ]}
      accessibilityLabel={`PV Input. ${
        renderedSolarInput === "-"
          ? "-"
          : `${renderedSolarInput} watts`
      }${online ? "" : ". Offline."}`}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconChip, { backgroundColor: d.pvIconBg }]}>
            <Animated.View style={{ transform: [{ rotate }] }}>
              <Ionicons name="sunny" size={22} color={d.pvIcon} />
            </Animated.View>
          </View>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText variant="caption" style={[styles.title, { color: d.cardBorder }]}>
                PV Input (Solar)
              </AppText>
              {highlighted ? (
                <View style={[styles.highlightPill, { backgroundColor: d.pvHighlightPillBg }]}>
                  <AppText style={[styles.highlightPillText, { color: d.pvHighlightPillText }]}>
                    Highlighted
                  </AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.valueRow}>
              <AppText style={styles.value}>
                {renderedSolarInput}
              </AppText>
              {renderedSolarInput === "-" ? null : (
                <AppText style={[styles.unit, { color: d.metricLabel }]}> W </AppText>
              )}
              <AppText style={[styles.rate, { color: d.metricLabel }]}>live rate</AppText>
            </View>
          </View>
        </View>
        <View style={[styles.statusPill, { backgroundColor: pillBg }]}>
          <AppText numberOfLines={1} style={[styles.statusText, { color: pillText }]}>{status}</AppText>
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: d.gridBorder }]}>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>PV Voltage</AppText>
          <AppText style={styles.gridValue}>
            {renderedSolarVoltage}
          </AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>PV Current</AppText>
          <AppText style={styles.gridValue}>
            {renderedSolarCurrent}
          </AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>
            Solar Timer
          </AppText>
          <AppText style={[styles.gridValue, { color: d.cardBorder }]}>
            {renderedSolarTimer}
          </AppText>
        </View>
      </View>

      <View
        style={[
          styles.tempRow,
          { backgroundColor: d.pvTempBg, borderColor: d.pvTempBorder },
        ]}
      >
        <AppText style={[styles.tempLabel, { color: d.pvPillText }]}>
          🌡️ Panel Temp (DHT11)
        </AppText>
        <AppText style={[styles.tempValue, { color: d.pvTempText }]}>
          {tempLabel}
        </AppText>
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
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    iconChip: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    title: { fontSize: 12, fontWeight: "800" },
    highlightPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
    highlightPillText: { fontSize: 9, fontWeight: "700" },
    valueRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap" },
    value: { fontSize: 18, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] },
    unit: { fontSize: 12, fontWeight: "600" },
    rate: { fontSize: 12, fontWeight: "600" },
    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 0, maxWidth: "42%" },
    statusText: { fontSize: 11, fontWeight: "700" },
    grid: {
      flexDirection: "row",
      borderTopWidth: 1,
      paddingTop: 8,
      gap: 8,
    },
    gridCell: { flex: 1, alignItems: "center", minWidth: 0 },
    gridLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
    gridValue: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.text,
      fontVariant: ["tabular-nums"],
      textAlign: "center",
    },
    tempRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 6,
      gap: 8,
    },
    tempLabel: { fontSize: 11, fontWeight: "600", flexShrink: 1 },
    tempValue: { fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"], flexShrink: 1 },
  });

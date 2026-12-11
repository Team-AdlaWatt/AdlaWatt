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
import { BATTERY_RESERVE_WH } from "@/constants/battery";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type { MonitoringData } from "@/services/monitoringSchema";
import {
  formatMetric,
  formatTemperatureStatusLabel,
} from "@/utils/monitoringDisplay";

type BatteryStatusCardProps = {
  monitoring: MonitoringData | null;
  online?: boolean;
  highlighted?: boolean;
  usableWh?: number;
  cutoff?: boolean;
  warning?: boolean;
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

function resolveBatLabel(
  online: boolean,
  cutoff: boolean,
  status: string | null | undefined,
): string {
  // Priority 1: If not online, clear the field.
  if (!online) return "-";
  // Priority 2: If at cutoff, always show "Charge Needed" regardless of status
  if (cutoff) return "Charge Needed";
  // Priority 3: Show charging status
  if (status === "Charging" || status === "Pass-Through") return "Charging";
  // Priority 4: Show discharging status
  if (status === "Discharging") return "Discharging";
  // Priority 5: Show idle status
  if (status === "Idle") return "Standby";
  // Priority 6: Show reading error status
  if (status === "Reading Error") return "Reading Error";
  return "-";
}

export default function BatteryStatusCard({
  monitoring,
  online = false,
  highlighted = false,
  usableWh,
  cutoff: cutoffProp,
  warning: warningProp,
  style,
}: BatteryStatusCardProps) {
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

  const live = online ? monitoring : null;
  const level = live?.battery_level;
  const hasLevel =
    online &&
    typeof level === "number" &&
    Number.isFinite(level);
  const pct = hasLevel ? level : 0;
  const cutoff = !online
    ? false
    : cutoffProp ?? (hasLevel && pct <= 20);
  const warn = !online
    ? false
    : warningProp ?? (!cutoff && pct <= 40);

  const batColor = !online
    ? d.batOffline
    : cutoff
      ? d.batCutoff
      : warn
        ? d.batWarn
        : d.batGood;

  const status = live?.battery_status;
  const isCharging = status === "Charging" || status === "Pass-Through";
  const isDischarging = status === "Discharging";
  const shouldPulse = online && !reduceMotion && (isCharging || isDischarging || cutoff);

  useEffect(() => {
    pulse.stopAnimation();
    if (shouldPulse) {
      pulse.setValue(1);
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ).start();
    } else {
      pulse.setValue(1);
    }
  }, [shouldPulse, pulse]);

  const batLabel = resolveBatLabel(online, cutoff, status);
  const pillBg = !online ? d.batPillBgOffline : cutoff ? d.batPillBgCutoff : d.batPillBg;
  const pillText = !online ? d.batPillTextOffline : cutoff ? d.batPillTextCutoff : d.batPillText;

  const hasWattHours =
    online &&
    typeof live?.watt_hours === "number" &&
    Number.isFinite(live.watt_hours);
  const hasUsableSource = hasLevel || hasWattHours;
  const usableText =
    online &&
    hasUsableSource &&
    usableWh != null &&
    Number.isFinite(usableWh)
      ? `${usableWh.toFixed(0)} Wh usable`
      : "-";

  const borderColor = cutoff ? d.cardBorderCutoff : highlighted ? d.cardBorder : d.cardBorder;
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

  const boxTemp = live?.interior_temp;
  const boxTempStatus = live?.interior_temp_status;
  const boxTempValid =
    boxTemp != null && Number.isFinite(boxTemp);
  const boxTempStatusLabel =
    online && boxTempStatus
      ? formatTemperatureStatusLabel(boxTempStatus)
      : "-";
  const boxTempValue =
    online && boxTempValid
      ? `${boxTemp.toFixed(1)} °C`
      : "-";
  const tempLabel = !online
    ? "-"
    : boxTempValid || boxTempStatus
      ? `${boxTempValue} • ${boxTempStatusLabel}`
      : "-";

  const fillPct =
    online && hasLevel
      ? Math.max(0, Math.min(100, pct))
      : 0;

  return (
    <View
      style={[
        styles.card,
        { borderColor },
        hlStyle,
        style,
      ]}
      accessibilityLabel={`Battery Bank. ${
        hasLevel ? `${Math.round(pct)} percent` : "-"
      }. ${batLabel}${online ? "" : ". Offline."}`}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconChip, { backgroundColor: cutoff ? d.batIconBgCutoff : d.batIconBg }]}>
            <View style={[styles.batteryIcon, { borderColor: batColor }]}>
              <Animated.View
                style={[
                  styles.batteryFill,
                  {
                    backgroundColor: batColor,
                    width: `${fillPct}%`,
                    opacity: pulse,
                  },
                ]}
              />
              <View style={[styles.batteryNub, { backgroundColor: batColor }]} />
            </View>
          </View>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText variant="caption" style={[styles.title, { color: cutoff ? d.cardBorderCutoff : d.cardBorder }]}>
                Battery Bank
              </AppText>
              {highlighted ? (
                <View style={[styles.highlightPill, { backgroundColor: d.batHighlightPillBg }]}>
                  <AppText style={[styles.highlightPillText, { color: d.batHighlightPillText }]}>Highlighted</AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.valueRow}>
              <AppText style={styles.value}>
                {hasLevel ? `${Math.round(pct)}%` : "-"}
              </AppText>
              <AppText style={[styles.subValue, { color: d.metricLabel }]}>
                {usableText === "-" ? "-" : ` • ${usableText}`}
              </AppText>
            </View>
          </View>
        </View>
        <View style={[styles.statusPill, { backgroundColor: pillBg }]}>
          <AppText numberOfLines={1} style={[styles.statusText, { color: pillText }]}>{batLabel}</AppText>
        </View>
      </View>

      <View style={[styles.barTrack, { backgroundColor: d.batBarTrack }]}>
        <View style={[styles.barFill, { width: `${fillPct}%`, backgroundColor: batColor }]} />
      </View>

      <View style={styles.grid}>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>Voltage</AppText>
          <AppText style={styles.gridValue}>{m(live?.voltage, " V", { decimals: 1 })}</AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>Time Remaining</AppText>
          <AppText style={styles.gridValue}>
            {online && live?.time_remaining?.trim()
              ? live.time_remaining
              : "-"}
          </AppText>
        </View>
        <View style={styles.gridCell}>
          <AppText style={[styles.gridLabel, { color: d.metricLabel }]}>20% Cutoff</AppText>
          <AppText style={styles.gridValue}>
            {online ? `${BATTERY_RESERVE_WH} Wh` : "-"}
          </AppText>
        </View>
      </View>

      <View style={[styles.tempRow, { backgroundColor: d.batTempBg, borderColor: d.batTempBorder }]}>
        <AppText style={[styles.tempLabel, { color: d.batTempLabel }]}>🌡️ Inside Box (DHT22)</AppText>
        <AppText style={[styles.tempValue, { color: d.batTempText }]}>{tempLabel}</AppText>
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
    batteryIcon: {
      width: 26,
      height: 14,
      borderWidth: 2,
      borderRadius: 3,
      justifyContent: "center",
      padding: 1,
      overflow: "visible",
    },
    batteryFill: { height: "100%", borderRadius: 1 },
    batteryNub: {
      position: "absolute",
      right: -5,
      width: 3,
      height: 6,
      borderTopRightRadius: 2,
      borderBottomRightRadius: 2,
    },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    title: { fontSize: 12, fontWeight: "800" },
    highlightPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
    highlightPillText: { fontSize: 9, fontWeight: "700" },
    valueRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", flex: 1 },
    value: { fontSize: 18, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] },
    subValue: { fontSize: 12, fontWeight: "600" },
    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 0, maxWidth: "42%" },
    statusText: { fontSize: 11, fontWeight: "700" },
    barTrack: { width: "100%", height: 10, borderRadius: 999, overflow: "hidden" },
    barFill: { height: "100%", borderRadius: 999 },
    grid: { flexDirection: "row", paddingTop: 2, gap: 8 },
    gridCell: { flex: 1, alignItems: "center", minWidth: 0 },
    gridLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
    gridValue: { fontSize: 12, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"], textAlign: "center" },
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

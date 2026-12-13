import React, { useMemo } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import AppText from "@/components/ui/AppText";
import StatusDot, { type StatusDotStatus } from "@/components/ui/StatusDot";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

type DeviceOfflineCardProps = {
  title: string;
  subtitle?: string | null;
  rightLabel?: string | null;
  /** Status circle: red offline (default) / green online. No emoji. */
  status?: StatusDotStatus;
  style?: StyleProp<ViewStyle>;
};

export default function DeviceOfflineCard({
  title,
  subtitle,
  rightLabel,
  status = "offline",
  style,
}: DeviceOfflineCardProps) {
  const colors = useAppColors();
  const d = colors.dashboard;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isOnline = status === "online";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isOnline ? d.batIconBg : d.offlineBg,
          borderColor: isOnline ? d.cardBorder : d.offlineBorder,
        },
        style,
      ]}
      accessibilityRole={isOnline ? "summary" : "alert"}
      accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ""}`}
    >
      <View style={styles.left}>
        <View style={styles.titleRow}>
          <StatusDot status={status} size={10} style={styles.dot} />
          <AppText
            style={[
              styles.title,
              { color: isOnline ? d.cardBorder : d.offlineText },
            ]}
          >
            {title}
          </AppText>
        </View>
        {subtitle ? (
          <AppText
            style={[
              styles.subtitle,
              { color: isOnline ? d.cardBorder : d.offlineText },
            ]}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {rightLabel ? (
        <AppText
          style={[
            styles.right,
            { color: isOnline ? d.cardBorder : d.offlineText },
          ]}
        >
          {rightLabel}
        </AppText>
      ) : null}
    </View>
  );
}

const createStyles = (_colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginBottom: 12,
    },
    left: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    dot: { marginRight: 1 },
    title: { fontSize: 11, fontWeight: "700", flexShrink: 1 },
    subtitle: { fontSize: 10, fontWeight: "600", opacity: 0.9, marginTop: 1 },
    right: { fontSize: 10, fontWeight: "600", opacity: 0.9, flexShrink: 0 },
  });

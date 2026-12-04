import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

// ============================================================
// ANALYTICS PROTOTYPE CARD
//
// Prototype analytics-card shell + header, sized like the
// dashboard `AnalyticsChartCard` / `monitorCard`:
//   width 100%, colors.glass.white, borderWidth 3,
//   borderRadius 15, colors.cardBorder, overflow hidden
//   header: colors.headerBackground, paddingH14 / V9,
//   icon 30 colors.headerContent, title 16, range badge text-[10px]
//   body padding 16
// ============================================================

export type AnalyticsPrototypeCardProps = {
  /** Prototype title, e.g. "Solar Yield (PV Energy)". */
  title: string;
  /** Leading emoji kept from prototype (☀️ / 💡 / 🔋). */
  emoji?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Right-side current-range badge (Daily / Weekly / Monthly / Yearly). */
  rangeLabel?: string;
  children: React.ReactNode;
};

export default function AnalyticsPrototypeCard({
  title,
  emoji,
  icon,
  rangeLabel,
  children,
}: AnalyticsPrototypeCardProps) {
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.headerPanel}>
        <View style={styles.headerLeft}>
          {icon ? (
            <Ionicons name={icon} size={30} color={colors.headerContent} />
          ) : emoji ? (
            <AppText style={styles.emoji}>{emoji}</AppText>
          ) : null}
          <AppText variant="heading" style={styles.headerTitle} numberOfLines={1}>
            {title}
          </AppText>
        </View>
        {rangeLabel ? (
          <AppText variant="caption" style={styles.rangeBadge} numberOfLines={1}>
            {rangeLabel}
          </AppText>
        ) : null}
      </View>

      <View style={styles.body}>{children}</View>
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      backgroundColor: colors.glass.white,
      borderWidth: 3,
      borderColor: colors.cardBorder,
      borderRadius: 15,
      overflow: "hidden",
      marginBottom: 18,
    },
    headerPanel: {
      width: "100%",
      backgroundColor: colors.headerBackground,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", flexShrink: 1, minWidth: 0 },
    emoji: { fontSize: 22, marginRight: 8 },
    headerTitle: { color: colors.headerContent, fontSize: 16, fontWeight: "600", marginLeft: 8, flexShrink: 1 },
    rangeBadge: { color: colors.headerContent, fontSize: 10, opacity: 0.9, flexShrink: 0 },
    body: { padding: 16, gap: 10 },
  });

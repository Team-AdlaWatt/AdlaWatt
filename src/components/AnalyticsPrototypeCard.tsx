import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { Card } from "@/constants/sizing";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

// ============================================================
// ANALYTICS CARD (dashboard `AnalyticsChartCard` shell + header)
//
// Header = dashboard card header:
//   width 100%, colors.headerBackground, paddingH14 / V9,
//   flexDirection row, alignItems center, justifyContent flex-start,
//   <Ionicons size=30 color=colors.headerContent>, title 16/600, range text-[10px]
// Card = dashboard sizing:
//   colors.glass.white, borderWidth 3, borderRadius 15,
//   colors.cardBorder, overflow hidden, marginBottom 18, body pad16
// No emoji; icons are Ionicons like dashboard cards.
// ============================================================

export type AnalyticsPrototypeCardProps = {
  title: string;
  /** Ionicons name (dashboard-style), NOT emoji. */
  icon: keyof typeof Ionicons.glyphMap;
  /** Current range badge (Daily / Weekly / Monthly / Yearly). */
  rangeLabel?: string;
  children: React.ReactNode;
};

export default function AnalyticsPrototypeCard({
  title,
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
          <Ionicons name={icon} size={30} color={colors.headerContent} />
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
    headerLeft: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", flexShrink: 1, minWidth: 0 },
    headerTitle: { color: colors.headerContent, fontSize: 16, fontWeight: "600", marginLeft: 8, flexShrink: 1 },
    rangeBadge: { color: colors.headerContent, fontSize: 12, opacity: 0.9, flexShrink: 0 },
    body: { padding: Card.padding, gap: 10 },
  });

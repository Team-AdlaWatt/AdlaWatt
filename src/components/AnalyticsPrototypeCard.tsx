import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { Card, Touch, Type } from "@/constants/sizing";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

// ============================================================
// ANALYTICS CARD (dashboard `AnalyticsChartCard` shell + header)
//
// Header = dashboard card header:
//   dashboard monitoring header: no accent panel, 40x40 icon chip,
//   Ionicons size=22, title 12/700, row gap 8, no `Daily` range text.
// Card = dashboard sizing:
//   colors.surface, borderWidth 2, borderRadius 16,
//   colors.dashboard.cardBorder, marginBottom 18, body pad16
// No emoji; icons are Ionicons like dashboard cards.
// ============================================================

export type AnalyticsPrototypeCardProps = {
  title: string;
  /** Ionicons name (dashboard-style), NOT emoji. */
  icon: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
};

export default function AnalyticsPrototypeCard({
  title,
  icon,
  children,
}: AnalyticsPrototypeCardProps) {
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.headerPanel}>
        <View style={styles.headerLeft}>
          <View style={styles.iconChip}>
            <Ionicons name={icon} size={22} color={colors.dashboard.cardBorder} />
          </View>
          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText variant="caption" style={styles.headerTitle} numberOfLines={1}>
                {title}
              </AppText>
            </View>
          </View>
        </View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.dashboard.cardBorder,
      borderRadius: 16,
      overflow: "hidden",
      marginBottom: 18,
    },
    headerPanel: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: Card.padding,
      paddingVertical: 9,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", flexShrink: 1, minWidth: 0, gap: 10 },
    iconChip: { width: Touch.icon + 16, height: Touch.icon + 16, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0, backgroundColor: colors.dashboard.pvIconBg },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    headerTitle: { color: colors.dashboard.cardBorder, fontSize: Type.caption, fontWeight: "800", flexShrink: 1 },
    body: {
      padding: Card.padding,
      gap: 10,
      // Divider line under header, same as AnalyticsCard.reportBody
      // ("Generate Overall Report"): borderTopWidth 1 + gridBorder.
      borderTopWidth: 1,
      borderTopColor: colors.dashboard.gridBorder,
    },
  });

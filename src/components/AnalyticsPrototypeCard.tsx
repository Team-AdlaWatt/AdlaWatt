import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { Card } from "@/constants/sizing";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

// ============================================================
// ANALYTICS CARD (dashboard-sized, no green header, no thick border)
//
// Shell matches dashboard cards (ScreenHeaderCard + WeatherCard):
//   width 100%, colors.surface / colors.glass.white,
//   borderWidth 2, borderRadius 16, colors.dashboard.cardBorder,
//   padding Card.padding (16), gap, marginBottom Card.gap,
//   NO separate green header bar / no borderWidth 3.
// Title is a normal (non-green) heading inside; content = graph only.
// ============================================================

export type AnalyticsPrototypeCardProps = {
  /** Non-green card title, e.g. "Solar Yield (PV Energy)". */
  title: string;
  /** Optional leading emoji kept (☀️ / 💡 / 🔋); not on a green bar. */
  emoji?: string;
  children: React.ReactNode;
};

export default function AnalyticsPrototypeCard({
  title,
  emoji,
  children,
}: AnalyticsPrototypeCardProps) {
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        {emoji ? <AppText style={styles.emoji}>{emoji}</AppText> : null}
        <AppText variant="body" style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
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
      padding: Card.padding,
      gap: 10,
      marginBottom: Card.gap,
    },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
    emoji: { fontSize: 18 },
    title: { color: colors.text, fontWeight: "700", flexShrink: 1 },
    body: { gap: 10 },
  });

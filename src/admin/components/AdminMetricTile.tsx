import React from "react";
import { StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";

// ============================================================
// ADMIN METRIC TILE
//
// Exact copy of the household analytics `MetricTile`
// (src/app/dashboard/analytics.tsx:625-639): 12px label +
// 12px/800 tabular-nums value, centered, flex 1. Kept
// admin-local so the user screen is never touched.
// ============================================================

export default function AdminMetricTile({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const colors = useAppColors();

  return (
    <View style={styles.tile}>
      <AppText
        style={[styles.label, { color: colors.textSecondary }]}
        numberOfLines={1}
      >
        {label}
      </AppText>

      <AppText
        style={[styles.value, { color: colors.text }]}
        numberOfLines={1}
      >
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minWidth: 0, alignItems: "center" },
  label: { fontSize: 12 },
  value: {
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
});

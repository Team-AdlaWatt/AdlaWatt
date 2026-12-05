import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { FREQUENCIES, type ChartFrequency } from "@/services/analyticsService";
import { Control } from "@/constants/sizing";
import { useAppColors } from "@/hooks/useAppColors";

// ============================================================
// SEGMENTED RANGE (prototype `renderSegmentedRange` port)
//
//   grid-cols-4 gap-1 p-1 rounded-xl, #EFE9D2
//   py-1.5 rounded-lg text-[11px] font-bold
//   active #0B7A4B + white; inactive #525D55
//   Daily / Weekly / Monthly / Yearly (ChartFrequency)
// ============================================================


export type SegmentedRangeProps = {
  value: ChartFrequency;
  onChange: (value: ChartFrequency) => void;
  /** Card key for accessibility labels. */
  cardKey?: string;
  options?: ChartFrequency[];
};

export default function SegmentedRange({
  value,
  onChange,
  cardKey,
  options = FREQUENCIES,
}: SegmentedRangeProps) {
  const colors = useAppColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const count = options.length;

  return (
    <View style={styles.track}>
      {options.map((opt) => {
        const active = value === opt;
        return (
          <Pressable
            key={opt}
            onPress={() => onChange(opt)}
            style={({ pressed }) => [
              styles.segment,
              { flex: 1, width: `${100 / count}%` },
              active ? styles.active : null,
              pressed ? styles.pressed : null,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${cardKey ? `${cardKey} ` : ""}${opt} view`}
          >
            <AppText style={[styles.label, { color: active ? colors.onPrimary : colors.textSecondary }]} numberOfLines={1}>
              {opt}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useAppColors>) =>
  StyleSheet.create({
    track: {
      flexDirection: "row",
      gap: 4,
      padding: 3,
      borderRadius: 12,
      backgroundColor: colors.selectedWash,
    },
    segment: { paddingVertical: 4, minHeight: Control.buttonCompact, borderRadius: 8, alignItems: "center", justifyContent: "center" },
    active: { backgroundColor: colors.primary },
    pressed: { opacity: 0.85 },
    label: { fontSize: 12, fontWeight: "800" },
  });

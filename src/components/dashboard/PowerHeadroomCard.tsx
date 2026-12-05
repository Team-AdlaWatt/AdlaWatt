import React, { useMemo } from "react";
import {
  Pressable,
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
import { Touch } from "@/constants/sizing";
import type { SystemFlowMetrics } from "@/services/systemFlow";

type PowerHeadroomCardProps = {
  metrics: SystemFlowMetrics;
  detail?: string | null;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export default function PowerHeadroomCard({
  metrics,
  detail,
  onPress,
  style,
}: PowerHeadroomCardProps) {
  const colors = useAppColors();
  const d = colors.dashboard;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const headline = !metrics.online
    ? "Device offline"
    : metrics.cutoff
      ? "0 W available — Recharge battery first!"
      : `Max safe add: ${metrics.headroomW} W (Advisory: ≤${metrics.advisoryW} W)`;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: d.headroomBg,
          borderColor: d.headroomBorder,
        },
        pressed && onPress ? styles.pressed : null,
        style,
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`Strict power headroom. ${headline}${detail ? `. ${detail}` : ""}`}
    >
      <View style={styles.textWrap}>
        <AppText
          variant="caption"
          style={[styles.title, { color: d.headroomTitle }]}
        >
          💡 STRICT POWER HEADROOM
        </AppText>
        <AppText style={styles.headline}>{headline}</AppText>
        {detail ? (
          <AppText
            variant="caption"
            style={[styles.subline, { color: d.headroomSubline }]}
            numberOfLines={1}
          >
            {detail}
          </AppText>
        ) : null}
      </View>

      {onPress ? (
        <View style={[styles.guideBtn, { backgroundColor: d.headroomBtnBg }]}>
          <AppText style={[styles.guideText, { color: d.headroomBtnText }]}>
            Guide →
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      alignItems: "center",
      borderRadius: 16,
      borderWidth: 2,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginBottom: 12,
      minHeight: Touch.target,
      paddingHorizontal: 14,
      paddingVertical: 14,
      width: "100%",
    },
    textWrap: {
      flex: 1,
      gap: 2,
      minWidth: 160,
    },
    title: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.2,
    },
    headline: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
    },
    subline: {
      fontSize: 11,
    },
    guideBtn: {
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 6,
      minHeight: 44,
      justifyContent: "center",
      flexShrink: 0,
    },
    guideText: {
      fontSize: 11,
      fontWeight: "700",
    },
    pressed: {
      opacity: 0.7,
    },
  });

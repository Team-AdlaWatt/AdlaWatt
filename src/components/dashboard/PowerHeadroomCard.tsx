import { Ionicons } from "@expo/vector-icons";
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
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  const tone = !metrics.online
    ? colors.textSecondary
    : metrics.cutoff
      ? colors.error
      : colors.bar.online;

  const headline = !metrics.online
    ? "Device offline — readings paused"
    : metrics.cutoff
      ? "0 W available — recharge first"
      : `Max safe add: ${metrics.headroomW} W`;

  const advisory = !metrics.online
    ? "Live telemetry unavailable"
    : metrics.cutoff
      ? "20% protected reserve cannot be used"
      : `Advisory: ≤ ${metrics.advisoryW} W · ${detail ?? "Weather-aware advisory for the 60Ah bank."}`;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        { borderLeftColor: tone },
        pressed && onPress ? styles.pressed : null,
        style,
      ]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${headline}. ${advisory}`}
    >
      <View style={styles.textWrap}>
        <AppText
          variant="caption"
          style={[styles.title, { color: tone }]}
        >
          STRICT POWER HEADROOM
        </AppText>
        <AppText
          variant="body"
          style={styles.headline}
        >
          {headline}
        </AppText>
        <AppText
          variant="caption"
          style={styles.advisory}
        >
          {advisory}
        </AppText>
      </View>

      {onPress ? (
        <View style={styles.action}>
          <AppText
            variant="caption"
            style={[styles.actionText, { color: tone }]}
          >
            Guide
          </AppText>
          <Ionicons
            name="chevron-forward"
            size={Touch.iconCompact}
            color={tone}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      alignItems: "center",
      backgroundColor: colors.primaryWash,
      borderColor: colors.border,
      borderLeftWidth: 5,
      borderRadius: 14,
      borderWidth: 1,
      flexDirection: "row",
      gap: 8,
      marginBottom: 12,
      minHeight: Touch.target,
      paddingHorizontal: 12,
      paddingVertical: 10,
      width: "100%",
    },
    textWrap: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    title: {
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.4,
    },
    headline: {
      color: colors.text,
      fontWeight: "700",
    },
    advisory: {
      color: colors.textSecondary,
      fontSize: 12,
    },
    action: {
      alignItems: "center",
      flexDirection: "row",
      gap: 2,
      minHeight: Touch.target,
      minWidth: Touch.target,
    },
    actionText: {
      fontSize: 12,
      fontWeight: "700",
    },
    pressed: {
      opacity: 0.7,
    },
  });

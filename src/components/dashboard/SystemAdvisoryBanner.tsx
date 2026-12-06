import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import AppText from "@/components/ui/AppText";
import { Touch } from "@/constants/sizing";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type {
  SystemAdvisory,
  SystemAdvisorySeverity,
} from "@/services/systemFlow";

type SystemAdvisoryBannerProps = {
  advisory: SystemAdvisory | null;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
};

const getIcon = (
  severity: SystemAdvisorySeverity,
): keyof typeof Ionicons.glyphMap =>
  severity === "critical"
    ? "alert-circle"
    : severity === "warning"
      ? "warning-outline"
      : "information-circle-outline";

export default function SystemAdvisoryBanner({
  advisory,
  onAction,
  style,
}: SystemAdvisoryBannerProps) {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  if (!advisory) {
    return null;
  }

  const tone =
    advisory.severity === "critical"
      ? colors.error
      : advisory.severity === "warning"
        ? colors.warning
        : colors.primary;

  const title = t(
    advisory.titleKey,
    advisory.params,
  );
  const body = t(
    advisory.detailKey,
    advisory.params,
  );

  return (
    <View
      style={[
        styles.card,
        { borderLeftColor: tone },
        style,
      ]}
      accessibilityRole="alert"
      accessibilityLabel={`${title}. ${body}`}
    >
      <Ionicons
        name={getIcon(advisory.severity)}
        size={20}
        color={tone}
      />

      <View style={styles.textWrap}>
        <AppText
          variant="body"
          style={[styles.title, { color: tone }]}
        >
          {title}
        </AppText>

        <AppText
          variant="caption"
          style={styles.body}
        >
          {body}
        </AppText>
      </View>

      {advisory.action && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [
            styles.action,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={t(
            "systemAdvisory.review",
          )}
        >
          <Ionicons
            name="chevron-forward"
            size={Touch.iconCompact}
            color={tone}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderLeftWidth: 4,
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
      fontSize: 14,
      fontWeight: "700",
    },
    body: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 16,
    },
    action: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: Touch.target,
      minWidth: Touch.target,
    },
    pressed: {
      opacity: 0.7,
    },
  });

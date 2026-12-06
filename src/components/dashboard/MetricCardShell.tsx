import { Ionicons } from "@expo/vector-icons";
import React, {
  useMemo,
  type ReactNode,
} from "react";
import {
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

type MetricCardShellProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  value: string;
  unit?: string;
  tone: string;
  toneBackground: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export default function MetricCardShell({
  icon,
  title,
  value,
  unit,
  tone,
  toneBackground,
  children,
  style,
}: MetricCardShellProps) {
  const colors = useAppColors();
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  return (
    <View style={[styles.card, style]}>
      <View style={styles.header}>
        <View
          style={[
            styles.iconChip,
            { backgroundColor: toneBackground },
          ]}
        >
          <Ionicons name={icon} size={15} color={tone} />
        </View>

        <AppText
          variant="caption"
          numberOfLines={1}
          style={styles.title}
        >
          {title}
        </AppText>
      </View>

      <View style={styles.valueRow}>
        <AppText
          variant="heading"
          numberOfLines={1}
          style={[styles.value, { color: colors.text }]}
        >
          {value}
        </AppText>

        {unit ? (
          <AppText
            variant="caption"
            style={styles.unit}
          >
            {unit}
          </AppText>
        ) : null}
      </View>

      {children ? (
        <View style={styles.rows}>{children}</View>
      ) : null}
    </View>
  );
}

type MetricCardRowProps = {
  label: string;
  value: string;
  tone?: string;
};

export function MetricCardRow({
  label,
  value,
  tone,
}: MetricCardRowProps) {
  const colors = useAppColors();
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  return (
    <View style={styles.row}>
      <AppText
        variant="caption"
        numberOfLines={1}
        style={styles.rowLabel}
      >
        {label}
      </AppText>

      <AppText
        variant="caption"
        numberOfLines={1}
        style={[
          styles.rowValue,
          tone ? { color: tone } : null,
        ]}
      >
        {value}
      </AppText>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      flex: 1,
      minWidth: 0,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      minWidth: 0,
    },
    iconChip: {
      alignItems: "center",
      borderRadius: 999,
      height: 24,
      justifyContent: "center",
      width: 24,
    },
    title: {
      color: colors.textSecondary,
      flex: 1,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.3,
      textTransform: "uppercase",
    },
    valueRow: {
      alignItems: "flex-end",
      flexDirection: "row",
      gap: 3,
      minWidth: 0,
    },
    value: {
      fontSize: 22,
      fontWeight: "800",
      lineHeight: 26,
    },
    unit: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: "700",
      marginBottom: 3,
    },
    rows: {
      gap: 3,
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      justifyContent: "space-between",
      minWidth: 0,
    },
    rowLabel: {
      color: colors.textSecondary,
      flexShrink: 1,
      fontSize: 10,
      fontWeight: "600",
    },
    rowValue: {
      color: colors.text,
      flexShrink: 1,
      fontSize: 10,
      fontWeight: "700",
      textAlign: "right",
    },
  });

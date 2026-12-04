import React, { useMemo } from "react";
import {
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "@/components/ui/AppText";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import {
  ChartFrequency,
  FREQUENCIES,
} from "@/services/analyticsService";
import { Card, Type } from "@/constants/sizing";
import {
  SlidingToggle,
} from "@/components/ui/SlidingToggle";

/* ============================================================
   PROPS
   ============================================================ */

export interface AnalyticsChartCardProps {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  frequency?: ChartFrequency;
  onFrequencyChange?: (
    frequency: ChartFrequency,
  ) => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/* ============================================================
   CARD
   ============================================================ */

export default function AnalyticsChartCard({
  title,
  subtitle,
  icon,
  frequency,
  onFrequencyChange,
  children,
  footer,
}: AnalyticsChartCardProps) {
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  return (
    <View style={styles.card}>
      {/* Header / Accent Panel */}
      <View
        style={
          styles.headerPanel
        }
      >
        <View style={styles.headerLeft}>
          <View style={styles.iconChip}>
            <Ionicons
              name={icon}
              size={22}
              color={colors.dashboard.cardBorder}
            />
          </View>

          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText
                variant="caption"
                style={styles.headerTitle}
                numberOfLines={1}
              >
                {title}
              </AppText>
            </View>
          </View>
        </View>
      </View>

      {/* Body */}
      <View
        style={
          styles.body
        }
      >
        <AppText
          variant="caption"
          style={
            styles.subtitle
          }
        >
          {subtitle}
        </AppText>

        {frequency && onFrequencyChange ? (
          <SlidingToggle<ChartFrequency>
            value={frequency}
            onChange={onFrequencyChange}
            style={styles.frequencyToggleColors}
            options={FREQUENCIES.map(
              (option) => ({
                value: option,
                label: option,
                activeColor: colors.primary,
                accessibilityLabel:
                  `${title} ${option} view`,
              }),
            )}
          />
        ) : null}

        {/* Chart Area */}
        <View
          style={
            styles.chartArea
          }
        >
          {children}
        </View>

        {footer}
      </View>
    </View>
  );
}

/* ============================================================
   STYLES
   ============================================================ */

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.dashboard.cardBorder,
      borderRadius: 16,
      flexDirection: "column",
      alignItems: "stretch",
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
    iconChip: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0, backgroundColor: colors.dashboard.pvIconBg },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    headerTitle: {
      color: colors.dashboard.cardBorder,
      fontSize: Type.caption,
      fontWeight: "800",
      flexShrink: 1,
    },

    body: {
      padding: 16,
    },

    subtitle: {
      color:
        colors.textSecondary,
      lineHeight: 19,
      marginBottom: 12,
    },

    frequencyToggleColors: {
      width: "100%",
      backgroundColor:
        colors.scrimFaint,
      borderColor:
        colors.border,
      borderRadius: 12,
      marginBottom: 14,
    },

    chartArea: {
      width: "100%",
      minHeight: 200,
      alignItems: "stretch",
    },

    pressed: {
      opacity: 0.7,
    },
  });
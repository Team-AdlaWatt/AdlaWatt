import React from "react";
import {
  Animated,
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import AppText from "@/components/ui/AppText";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { getScreenPadding } from "@/constants/sizing";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type {
  OnboardingSlide as SlideData,
} from "@/constants/onboardingSlides";

// ============================================================
// ONBOARDING SLIDE
//
// One full-width page inside the pager. The parent drives
// `progressX` (the shared scroll offset); this component
// derives its own fade + vertical drift so content settles
// as it reaches the viewport center — the "fade and slide
// in on each swipe" effect, fully native-driver.
// ============================================================

interface OnboardingSlideProps {
  slide: SlideData;
  /** Screen width of this page. */
  width: number;
  /** Horizontal index of this slide. */
  index: number;
  /** Shared Animated.Value carrying the pager scroll X. */
  progressX: Animated.Value;
}

export default function OnboardingSlide({
  slide,
  width,
  index,
  progressX,
}: OnboardingSlideProps) {
  const { t } = useTranslation();
  const colors = useAppColors();

  // Dashboard-canonical sizing: breakpoints, shapes, and type all
  // come from DashboardMedium/sizing tokens. Short screens get the
  // compact hero so five bullet cards never clip.
  const { height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight > 0 && windowHeight < 640;

  const styles = React.useMemo(
    () =>
      getStyles(
        colors,
        getScreenPadding(width),
        isCompactHeight,
      ),
    [colors, width, isCompactHeight],
  );

  const inputRange = [
    (index - 1) * width,
    index * width,
    (index + 1) * width,
  ];

  const opacity = progressX.interpolate({
    inputRange,
    outputRange: [0.3, 1, 0.3],
    extrapolate: "clamp",
  });

  const translateY = progressX.interpolate({
    inputRange,
    outputRange: [24, 0, -24],
    extrapolate: "clamp",
  });

  return (
    <View style={[styles.page, { width }]}>
      <Animated.View
        style={[
          styles.content,
          { opacity, transform: [{ translateY }] },
        ]}
      >
        <View
          style={[
            styles.illustration,
            slide.kind === "icon" && [
              styles.medallion,
              { backgroundColor: colors.primaryWash },
            ],
          ]}
        >
          {slide.kind === "logo" ? (
            <Image
              source={require("../../../assets/images/adlawatt-logo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
          ) : (
            <Ionicons
              name={slide.icon ?? "sunny"}
              size={48}
              color={colors.primary}
            />
          )}
        </View>

        <AppText
          style={styles.title}
          accessibilityRole="header"
        >
          {t(slide.titleKey)}
        </AppText>

        {slide.subtitleKey ? (
          <AppText style={styles.subtitle}>
            {t(slide.subtitleKey)}
          </AppText>
        ) : null}

        {slide.bullets ? (
          <View style={styles.bullets}>
            {slide.bullets.map((bullet) => (
              <View
                key={bullet.labelKey}
                style={styles.bulletRow}
              >
                <View
                  style={[
                    styles.bulletIconChip,
                    { backgroundColor: colors.primaryWash },
                  ]}
                >
                  <Ionicons
                    name={bullet.icon}
                    size={DashboardMedium.touch.iconInline}
                    color={colors.primary}
                  />
                </View>
                <AppText style={styles.bulletText}>
                  {t(bullet.labelKey)}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        {slide.showSwipeHint ? (
          <AppText
            style={[
              styles.hint,
              { color: colors.primaryText },
            ]}
          >
            {t("onboarding.swipeHint")}
          </AppText>
        ) : null}
      </Animated.View>
    </View>
  );
}

// All sizes/shapes/text below are DashboardMedium tokens (the
// dashboard at FontSizeOption.Medium is canonical) — no ad-hoc
// numbers. `compact` shrinks only the hero on short screens.
const getStyles = (
  colors: AppColors,
  screenPadding: number,
  compact: boolean,
) =>
  StyleSheet.create({
    page: {
      flex: 1,
      paddingHorizontal: screenPadding,
      justifyContent: "center",
      alignItems: "stretch",
    },

    content: {
      flex: 1,
      width: "100%",
      maxWidth: 520,
      justifyContent: "center",
      alignItems: "center",
      alignSelf: "center",
    },

    illustration: {
      height: compact ? 96 : 120,
      width: compact ? 96 : 120,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: compact
        ? DashboardMedium.spacing.sm
        : DashboardMedium.spacing.md,
    },

    // Rounded square echoing the dashboard icon chips.
    medallion: {
      borderRadius: DashboardMedium.radius.xl,
    },

    logo: {
      width: compact ? 168 : 196,
      height: compact ? 104 : 120,
    },

    title: {
      fontSize: DashboardMedium.typography.heading,
      lineHeight: 28,
      fontWeight: "700",
      color: colors.text,
      textAlign: "center",
    },

    subtitle: {
      marginTop: DashboardMedium.spacing.sm,
      fontSize: DashboardMedium.type.body,
      lineHeight: 24,
      color: colors.textSecondary,
      textAlign: "center",
    },

    bullets: {
      alignSelf: "stretch",
      marginTop: DashboardMedium.dashboard.sectionSpacing,
      gap: DashboardMedium.dashboard.monitorGap,
    },

    // Mini dashboard card (BatteryStatusCard geometry): surface +
    // 2px cardBorder outline, dashboard card radius, compact padding.
    bulletRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: DashboardMedium.dashboard.monitorGap,
      backgroundColor: colors.surface,
      borderWidth: DashboardMedium.dashboard.borderWidth,
      borderColor: colors.dashboard.cardBorder,
      borderRadius: DashboardMedium.dashboard.cardRadius,
      paddingHorizontal: DashboardMedium.card.paddingCompact,
      paddingVertical: 10,
    },
    bulletIconChip: {
      width: 32,
      height: 32,
      borderRadius: DashboardMedium.radius.md,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },

    bulletText: {
      flex: 1,
      fontSize: DashboardMedium.type.compact,
      lineHeight: 20,
      color: colors.text,
    },

    hint: {
      marginTop: DashboardMedium.dashboard.sectionSpacing,
      fontSize: DashboardMedium.type.compact,
      fontWeight: "600",
      textAlign: "center",
    },
  });

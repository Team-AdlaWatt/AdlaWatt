import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import AppText from "@/components/ui/AppText";
import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import { formatLastUpdated } from "@/admin/format";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

export interface AdminTabDataProps<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  stale: boolean;
  onRetry: () => void;
}

export function AdminTabLoading() {
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  return (
    <View style={styles.center}>
      <ActivityIndicator
        size="large"
        color={colors.primary}
      />
    </View>
  );
}

interface AdminTabErrorProps {
  message: string;
  onRetry: () => void;
}

export function AdminTabError({
  message,
  onRetry,
}: AdminTabErrorProps) {
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  return (
    <View style={styles.center}>
      <AppText variant="body" style={styles.errorText}>
        {message}
      </AppText>

      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Retry loading admin data"
        style={({ pressed }) => [
          styles.retryButton,
          pressed && styles.pressed,
        ]}
      >
        <AppText variant="body" style={styles.retryText}>
          Retry
        </AppText>
      </Pressable>
    </View>
  );
}

interface AdminTabHeaderProps {
  title: string;
  subtitle: string;
}

export function AdminTabHeader({ title, subtitle, icon = "grid-outline" }: AdminTabHeaderProps & { icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <AnalyticsPrototypeCard title={title} icon={icon}>
      <AppText variant="caption" style={{ color: "inherit" }}>{subtitle}</AppText>
    </AnalyticsPrototypeCard>
  );
}

interface AdminFreshnessProps {
  lastUpdated: string | null;
  stale: boolean;
}

export function AdminFreshness({
  lastUpdated,
  stale,
}: AdminFreshnessProps) {
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  return (
    <View style={styles.freshnessRow}>
      <AppText
        variant="caption"
        style={styles.freshnessText}
      >
        Updated {formatLastUpdated(lastUpdated)}
      </AppText>

      {stale ? (
        <AppText
          variant="caption"
          style={styles.staleText}
        >
          Refresh failed — showing last known values
        </AppText>
      ) : null}
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    center: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 48,
      gap: 12,
    },

    errorText: {
      color: colors.textSecondary,
      textAlign: "center",
    },

    retryButton: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },

    retryText: {
      color: colors.onPrimary,
      fontWeight: "700",
    },

    pressed: {
      opacity: 0.7,
    },

    headerCard: {
      width: "100%",
      backgroundColor: colors.glass.white,
      borderWidth: 3,
      borderColor: colors.cardBorder,
      borderRadius: 15,
      padding: 18,
      gap: 6,
    },

    headerTitle: {
      color: colors.text,
      fontWeight: "700",
    },

    headerSub: {
      color: colors.textSecondary,
    },

    freshnessRow: {
      width: "100%",
      gap: 2,
    },

    freshnessText: {
      color: colors.textSecondary,
    },

    staleText: {
      color: colors.error,
      fontWeight: "600",
    },
  });

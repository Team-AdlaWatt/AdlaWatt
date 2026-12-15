import React from "react";
import { Image, ImageSourcePropType, StyleSheet, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { DashboardMedium } from "@/constants/dashboardMedium";

type ComponentStatus =
  | "Active"
  | "Inactive"
  | "Connected"
  | "Not Connected"
  | "Connecting"
  | "Unavailable";

type ComponentStatusBoxProps = {
  name: string;
  status: ComponentStatus;
  imageSource?: ImageSourcePropType;
};

const defaultImage = require("@/assets/images/components/toph.jpg");

export default function ComponentStatusBox({
  name,
  status,
  imageSource = defaultImage,
}: ComponentStatusBoxProps) {
  const colors = useAppColors();
  const isActive = status === "Active" || status === "Connected";
  const isUnresolved = status === "Connecting" || status === "Unavailable";
  const statusColor = isUnresolved
    ? colors.bar.capsule
    : isActive
      ? colors.primary
      : colors.error;
  const statusBg = isUnresolved
    ? colors.surface
    : isActive
      ? colors.dashboard.batPillBg
      : "#FEE2E2";
  const statusText = isUnresolved
    ? colors.textSecondary
    : isActive
      ? colors.dashboard.cardBorder
      : colors.error;

  const styles = React.useMemo(() => getStyles(colors), [colors]);

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: statusColor,
        },
      ]}
    >
      <View style={[styles.imageContainer, { borderColor: statusColor }]}>
        <Image
          source={imageSource}
          style={styles.image}
          resizeMode="contain"
          accessibilityLabel={name}
          onLoad={() => {
            if (__DEV__) {
              console.debug("Component image loaded", name);
            }
          }}
          onError={(event) => {
            console.warn(
              "Component image failed to load",
              name,
              event.nativeEvent.error,
            );
          }}
        />
      </View>

      <View style={styles.info}>
        <AppText variant="body" style={styles.name} numberOfLines={2}>
          {name}
        </AppText>
        <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
          <AppText
            variant="caption"
            style={[styles.statusText, { color: statusText }]}
            numberOfLines={1}
          >
            {status}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderRadius: DashboardMedium.dashboard.cardRadius,
      padding: 10,
    },
    imageContainer: {
      width: 44,
      height: 44,
      flexShrink: 0,
      backgroundColor: colors.placeholder,
      borderWidth: 2,
      borderRadius: 12,
      overflow: "hidden",
    },
    image: {
      width: "100%",
      height: "100%",
    },
    info: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    name: {
      flex: 1,
      minWidth: 0,
      color: colors.text,
      fontWeight: "700",
      flexShrink: 1,
    },
    statusPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      flexShrink: 0,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "700",
    },
  });

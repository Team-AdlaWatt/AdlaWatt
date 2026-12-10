import React from "react";
import {
  Image,
  ImageSourcePropType,
  View,
} from "react-native";

import {
  useElectronicsCardStyles,
} from "@/components/forms/electronicsCard";
import AppText from "@/components/ui/AppText";
import { useAppColors } from "@/hooks/useAppColors";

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
  const isActive =
    status === "Active" || status === "Connected";

  const isUnresolved =
    status === "Connecting" ||
    status === "Unavailable";

  const statusColor = isUnresolved
    ? colors.bar.capsule
    : isActive
      ? colors.primary
      : colors.error;

  const electronicsCardStyles =
    useElectronicsCardStyles();

  return (
    <View
      style={[
        electronicsCardStyles.boxSlim,
        {
          borderColor: statusColor,
          borderWidth: 2,
          borderStyle: "solid",
        },
      ]}
    >
      {/* Component Image */}
      <View
        style={[
          electronicsCardStyles.imageContainer,
          {
            borderColor: statusColor,
          },
        ]}
      >
        <Image
          source={imageSource}
          style={electronicsCardStyles.image}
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

      {/* Component Name */}
      <AppText
        variant="caption"
        style={electronicsCardStyles.name}
        numberOfLines={2}
      >
        {name}
      </AppText>
    </View>
  );
}

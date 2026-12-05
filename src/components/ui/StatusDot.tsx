import React from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

export type StatusDotStatus = "offline" | "online";

export type StatusDotProps = {
  /** Red for offline, green for online. */
  status?: StatusDotStatus;
  /** Diameter in dp. */
  size?: number;
  /** Override the dot color. */
  color?: string;
  style?: StyleProp<ViewStyle>;
};

// SVG status circle — replaces emoji (🔴 / 🟢) with a crisp dot.
// Matches app palette: red #DC2626 offline, green #0B7A4B online.
const STATUS_COLOR: Record<StatusDotStatus, string> = {
  offline: "#DC2626",
  online: "#0B7A4B",
};

export default function StatusDot({
  status = "offline",
  size = 10,
  color,
  style,
}: StatusDotProps) {
  const fill = color ?? STATUS_COLOR[status];

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      // Decorative: state is always conveyed by adjacent text/labels.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={style}
    >
      <Circle cx={6} cy={6} r={6} fill={fill} />
    </Svg>
  );
}

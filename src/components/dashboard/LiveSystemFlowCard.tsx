import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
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
import type {
  FlowNode,
  SystemFlowMetrics,
} from "@/services/systemFlow";

type LiveSystemFlowCardProps = {
  solarW: number | null | undefined;
  batterySoc: number | null | undefined;
  loadW: number | null | undefined;
  metrics: SystemFlowMetrics;
  focusedNode: FlowNode | null;
  onNodePress: (node: FlowNode) => void;
  style?: StyleProp<ViewStyle>;
};

type NodeConfig = {
  key: FlowNode;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  color: string;
  background: string;
};

export default function LiveSystemFlowCard({
  solarW,
  batterySoc,
  loadW,
  metrics,
  focusedNode,
  onNodePress,
  style,
}: LiveSystemFlowCardProps) {
  const colors = useAppColors();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  const statusLabel = !metrics.online
    ? "OFFLINE"
    : metrics.cutoff
      ? "20% CUTOFF"
      : metrics.warning
        ? "LOW BUDGET"
        : "LIVE ESTIMATE";

  const statusColor = !metrics.online
    ? colors.textSecondary
    : metrics.cutoff
      ? colors.error
      : metrics.warning
        ? colors.warning
        : colors.bar.online;

  const nodes: NodeConfig[] = [
    {
      key: "pv",
      icon: "sunny",
      label: "PV Input",
      value: metrics.online
        ? `${Math.round(solarW ?? 0)} W`
        : "—",
      color: colors.warning,
      background: colors.weather.yellow.bg,
    },
    {
      key: "battery",
      icon: "battery-full",
      label: "Battery",
      value: metrics.online
        ? `${Math.round(batterySoc ?? 0)}%`
        : "—",
      color: metrics.cutoff
        ? colors.error
        : colors.bar.online,
      background: metrics.cutoff
        ? colors.weather.red.bg
        : colors.weather.clear.bg,
    },
    {
      key: "load",
      icon: "flash",
      label: "AC Load",
      value: metrics.online
        ? `${Math.round(loadW ?? 0)} W`
        : "—",
      color: colors.chart.orange,
      background: colors.weather.orange.bg,
    },
  ];

  return (
    <View style={[styles.card, style]}>
      <View style={styles.header}>
        <AppText
          variant="body"
          style={styles.title}
        >
          Live System Flow
        </AppText>

        <View
          style={[
            styles.pill,
            { borderColor: statusColor },
          ]}
        >
          <View
            style={[
              styles.pillDot,
              { backgroundColor: statusColor },
            ]}
          />
          <AppText
            variant="caption"
            style={[
              styles.pillText,
              { color: statusColor },
            ]}
          >
            {statusLabel}
          </AppText>
        </View>
      </View>

      <View style={[styles.row, isNarrow && styles.rowNarrow]}>
        {nodes.map((node, index) => (
          <React.Fragment key={node.key}>
            <Pressable
              onPress={() => onNodePress(node.key)}
              style={({ pressed }) => [
                styles.node,
                {
                  backgroundColor: node.background,
                  borderColor:
                    focusedNode === node.key
                      ? colors.secondary
                      : "transparent",
                },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${node.label}: ${node.value}. Highlight details.`}
              accessibilityState={{
                selected: focusedNode === node.key,
              }}
            >
              <Ionicons
                name={node.icon}
                size={isNarrow ? 20 : Touch.icon}
                color={node.color}
              />
              <AppText
                variant="caption"
                numberOfLines={1}
                style={[styles.nodeLabel, isNarrow && styles.nodeLabelNarrow]}
              >
                {node.label}
              </AppText>
              <AppText
                variant="body"
                numberOfLines={1}
                style={[
                  styles.nodeValue,
                  isNarrow && styles.nodeValueNarrow,
                  { color: node.color },
                ]}
              >
                {node.value}
              </AppText>
            </Pressable>

            {index < nodes.length - 1 ? (
              <Ionicons
                name="arrow-forward"
                size={isNarrow ? 14 : Touch.iconCompact}
                color={colors.textSecondary}
              />
            ) : null}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: 16,
      borderWidth: 1,
      marginBottom: 12,
      padding: 12,
    },
    header: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "space-between",
      marginBottom: 10,
    },
    title: {
      color: colors.text,
      flexShrink: 1,
      fontWeight: "700",
      minWidth: 0,
    },
    pill: {
      alignItems: "center",
      borderWidth: 1,
      borderRadius: 999,
      flexDirection: "row",
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    pillDot: {
      borderRadius: 4,
      height: 8,
      width: 8,
    },
    pillText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "700",
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4,
    },
    rowNarrow: {
      gap: 2,
    },
    node: {
      alignItems: "center",
      borderWidth: 2,
      borderRadius: 12,
      flex: 1,
      minWidth: 0,
      gap: 2,
      justifyContent: "center",
      minHeight: 64,
      paddingHorizontal: 4,
      paddingVertical: 8,
    },
    nodeLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    nodeLabelNarrow: {
      fontSize: 11,
    },
    nodeValue: {
      fontSize: 16,
      fontWeight: "700",
    },
    nodeValueNarrow: {
      fontSize: 14,
    },
    pressed: {
      opacity: 0.7,
    },
  });

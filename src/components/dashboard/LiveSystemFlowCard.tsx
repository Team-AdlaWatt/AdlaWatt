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
        : "INVERTER READY";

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

      <View style={styles.row}>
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
                size={Touch.icon}
                color={node.color}
              />
              <AppText
                variant="caption"
                style={styles.nodeLabel}
              >
                {node.label}
              </AppText>
              <AppText
                variant="body"
                style={[
                  styles.nodeValue,
                  { color: node.color },
                ]}
              >
                {node.value}
              </AppText>
            </Pressable>

            {index < nodes.length - 1 ? (
              <Ionicons
                name="arrow-forward"
                size={Touch.iconCompact}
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
      justifyContent: "space-between",
      marginBottom: 10,
    },
    title: {
      color: colors.text,
      fontWeight: "700",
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
    node: {
      alignItems: "center",
      borderWidth: 2,
      borderRadius: 12,
      flex: 1,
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
    nodeValue: {
      fontSize: 16,
      fontWeight: "700",
    },
    pressed: {
      opacity: 0.7,
    },
  });

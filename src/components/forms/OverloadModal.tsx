import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import AppText from "@/components/ui/AppText";

// ============================================================
// OVERLOAD DETECTED PANEL
//
// Faithful React Native port of the prototype's forced-overload
// panel (#overloadModal in adlawatt_prototype.html):
//   Physical Outlet Overload Detected + "Please Unplug Immediately!",
//   +N W badge, reason, "What happens if left plugged in" consequences,
//   "I Unplugged It (Verify Load Dropped)" + "Trigger Smart Relay
//   Auto-Cutoff" actions. Styling/sizing matches the dashboard.
// ============================================================

type OverloadModalProps = {
  visible: boolean;
  onClose: () => void;
  onUnplug: () => void;
  onCutoff: () => void;
  /** Offending electronics name. */
  electronicsName?: string;
  /** Watts contributed by the offending load (shown as +N W). */
  watts?: number;
  /** Projected total load (W) after the offending electronics. */
  totalLoadW?: number;
  /** Capacity-violation reason text. */
  reason?: string;
  /** Consequence line 1 (cutoff timing / already at 20%). */
  consequence1?: string;
  /** Consequence line 2 (current draw / heat). */
  consequence2?: string;
};

const RED = "#DC2626";
const RED_BG = "#FFF5F5";
const CONSEQ_BG = "#FEE2E2";
const CONSEQ_BORDER = "#FCA5A5";
const CONSEQ_TEXT = "#7F1D1D";
const GREEN = "#0B7A4B";

export default function OverloadModal({
  visible,
  onClose,
  onUnplug,
  onCutoff,
  electronicsName,
  watts,
  totalLoadW,
  reason,
  consequence1,
  consequence2,
}: OverloadModalProps) {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleUnplug = useCallback(() => {
    onUnplug();
  }, [onUnplug]);

  const handleCutoff = useCallback(() => {
    onCutoff();
  }, [onCutoff]);

  const wattsLabel = typeof watts === "number" ? `+${Math.round(watts)} W` : "+W";
  const totalLabel = typeof totalLoadW === "number" ? `${Math.round(totalLoadW)} W` : "—";

  const reasonText =
    reason ??
    `You plugged in ${electronicsName ?? "this electronics"}${
      typeof watts === "number" ? ` (${Math.round(watts)} W)` : ""
    }, pushing total load to ${totalLabel}. Total exceeds safe limit!`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          {/* HEADER */}
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText style={styles.headerEyebrow}>
                {t("dashboard.overloadModal.eyebrow", {
                  defaultValue: "Physical Outlet Overload Detected",
                })}
              </AppText>
              <AppText style={styles.title}>
                {t("dashboard.overloadModal.title", { defaultValue: "Please Unplug Immediately!" })}
              </AppText>
            </View>
            <View style={styles.wattsBadge}>
              <AppText style={styles.wattsBadgeText}>{wattsLabel}</AppText>
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            {/* REASON */}
            <AppText style={styles.reason}>{reasonText}</AppText>

            {/* CONSEQUENCES */}
            <View style={styles.consequences}>
              <AppText style={styles.consequencesTitle}>WHAT HAPPENS IF LEFT PLUGGED IN:</AppText>
              <AppText style={styles.consequenceItem}>
                {consequence1 ??
                  t("dashboard.overloadModal.consequence1", {
                    defaultValue: "Battery hits 20% cutoff in minutes!",
                  })}
              </AppText>
              <AppText style={styles.consequenceItem}>
                {consequence2 ??
                  t("dashboard.overloadModal.consequence2", {
                    defaultValue: "High discharge current stresses battery cells & inverter.",
                  })}
              </AppText>
              <AppText style={styles.consequenceItem}>
                {t("dashboard.overloadModal.consequence3", {
                  defaultValue: "Rainy forecast ahead — you will lose lights & Wi-Fi tonight!",
                })}
              </AppText>
            </View>

            {/* ACTIONS */}
            <View style={styles.actions}>
              <Pressable
                onPress={handleUnplug}
                style={styles.unplugButton}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.overloadModal.unplug", {
                  defaultValue: "I Unplugged It (Verify Load Dropped)",
                })}
              >
                <AppText style={styles.unplugText}>
                  <Ionicons name="checkmark-outline" size={14} color="#FFFFFF" /> {t("dashboard.overloadModal.unplug", { defaultValue: "I Unplugged It (Verify Load Dropped)" })}
                </AppText>
              </Pressable>
              <Pressable
                onPress={handleCutoff}
                style={styles.cutoffButton}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.overloadModal.cutoff", {
                  defaultValue: "Trigger Smart Relay Auto-Cutoff",
                })}
              >
                <AppText style={styles.cutoffText}>
                  <Ionicons name="flash-outline" size={14} color={RED} /> {t("dashboard.overloadModal.cutoff", { defaultValue: "Trigger Smart Relay Auto-Cutoff" })}
                </AppText>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (_colors: AppColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(127, 29, 29, 0.78)",
      justifyContent: "center",
      alignItems: "center",
      padding: 12,
    },
    container: {
      backgroundColor: RED_BG,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: RED,
      overflow: "hidden",
      width: "100%",
      maxWidth: 420,
      maxHeight: "92%",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      backgroundColor: RED,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    headerText: { flex: 1, minWidth: 0 },
    headerEyebrow: {
      color: "rgba(255,255,255,0.9)",
      fontSize: 12,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    title: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", marginTop: 2 },
    wattsBadge: { backgroundColor: "#FFFFFF", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    wattsBadgeText: { color: RED, fontSize: 12, fontWeight: "800" },

    scroll: { flexShrink: 1 },
    body: { padding: 16, gap: 12 },

    reason: { color: CONSEQ_TEXT, fontSize: 12, fontWeight: "800", lineHeight: 18 },

    consequences: {
      backgroundColor: CONSEQ_BG,
      borderWidth: 1,
      borderColor: CONSEQ_BORDER,
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    consequencesTitle: { color: CONSEQ_TEXT, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
    consequenceItem: { color: CONSEQ_TEXT, fontSize: 12, lineHeight: 17 },

    actions: { gap: 8, paddingTop: 4 },
    unplugButton: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
    unplugText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
    cutoffButton: {
      backgroundColor: "#FFFFFF",
      borderWidth: 1,
      borderColor: RED,
      borderRadius: 12,
      paddingVertical: 8,
      alignItems: "center",
    },
    cutoffText: { color: RED, fontSize: 12, fontWeight: "800" },
  });

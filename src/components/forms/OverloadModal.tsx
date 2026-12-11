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
//   "I Unplugged It (Verify Load Dropped)" + "Verify Cutoff"
//   actions. Physical AC cutoff is hardware responsibility.
// ============================================================

type OverloadModalProps = {
  visible: boolean;
  onClose: () => void;
  onUnplug: () => void | Promise<void>;
  onCutoff: () => void | Promise<void>;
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
  /** Cutoff / recovery verification error. */
  errorMessage?: string | null;
};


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
  errorMessage,
}: OverloadModalProps) {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleUnplug = useCallback(async () => {
    await onUnplug();
  }, [onUnplug]);

  const handleCutoff = useCallback(async () => {
    await onCutoff();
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

            {errorMessage ? (
              <AppText style={styles.errorMessage} accessibilityRole="alert">
                {errorMessage}
              </AppText>
            ) : null}

            {/* ACTIONS */}
            <View style={styles.actions}>
              <Pressable
                onPress={() => void handleUnplug()}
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
                onPress={() => void handleCutoff()}
                style={styles.cutoffButton}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.overloadModal.cutoff", {
                  defaultValue: "Verify Cutoff",
                })}
              >
                <AppText style={styles.cutoffText}>
                  <Ionicons name="flash-outline" size={14} color={colors.error} /> {t("dashboard.overloadModal.cutoff", { defaultValue: "Verify Cutoff" })}
                </AppText>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 12,
    },
    container: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: colors.error,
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
      backgroundColor: colors.error,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    headerText: { flex: 1, minWidth: 0 },
    headerEyebrow: {
      color: colors.headerContent, opacity: 0.9,
      fontSize: 12,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    title: { color: colors.onPrimary, fontSize: 14, fontWeight: "800", marginTop: 2 },
    wattsBadge: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    wattsBadgeText: { color: colors.error, fontSize: 12, fontWeight: "800" },

    scroll: { flexShrink: 1 },
    body: { padding: 16, gap: 12 },

    reason: { color: colors.error, fontSize: 12, fontWeight: "800", lineHeight: 18 },
    errorMessage: { color: colors.error, fontSize: 12, fontWeight: "800", lineHeight: 17 },

    consequences: {
      backgroundColor: colors.error + '22',
      borderWidth: 1,
      borderColor: colors.error + '55',
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    consequencesTitle: { color: colors.error, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
    consequenceItem: { color: colors.error, fontSize: 12, lineHeight: 17 },

    actions: { gap: 8, paddingTop: 4 },
    unplugButton: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
    unplugText: { color: colors.onPrimary, fontSize: 12, fontWeight: "800" },
    cutoffButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 12,
      paddingVertical: 8,
      alignItems: "center",
    },
    cutoffText: { color: colors.error, fontSize: 12, fontWeight: "800" },
  });

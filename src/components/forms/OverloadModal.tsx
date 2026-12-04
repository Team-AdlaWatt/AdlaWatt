import React, { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import AppText from "@/components/ui/AppText";

type OverloadModalProps = {
  visible: boolean;
  onClose: () => void;
  onUnplug: () => void;
  onCutoff: () => void;
};

/**
 * Forced Overload modal — matches the prototype design.
 * Emergency overload with unplug appliance / relay cutoff actions.
 */
export default function OverloadModal({
  visible,
  onClose,
  onUnplug,
  onCutoff,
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <View style={styles.iconWrap}>
            <Text style={styles.icon}>⚠️</Text>
          </View>
          <AppText style={styles.title}>
            {t("dashboard.overloadModal.title", {
              defaultValue: "Forced Overload Detected",
            })}
          </AppText>
          <AppText style={styles.message}>
            {t("dashboard.overloadModal.message", {
              defaultValue:
                "System overload detected. Take immediate action to protect the battery and inverter.",
            })}
          </AppText>
          <View style={styles.actions}>
            <Pressable
              onPress={handleUnplug}
              style={styles.unplugButton}
            >
              <AppText style={styles.unplugText}>
                {t("dashboard.overloadModal.unplug", {
                  defaultValue: "Unplug Appliance",
                })}
              </AppText>
            </Pressable>
            <Pressable
              onPress={handleCutoff}
              style={styles.cutoffButton}
            >
              <AppText style={styles.cutoffText}>
                {t("dashboard.overloadModal.cutoff", {
                  defaultValue: "Relay Cutoff",
                })}
              </AppText>
            </Pressable>
          </View>
          <Pressable onPress={onClose} style={styles.cancelButton}>
            <AppText style={styles.cancelText}>
              {t("dashboard.overloadModal.cancel", {
                defaultValue: "Cancel",
              })}
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(15, 23, 42, 0.72)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    container: {
      backgroundColor: "#FAF8F0",
      borderRadius: 24,
      padding: 24,
      alignItems: "center",
      width: "80%",
      maxWidth: 320,
    },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: 16,
      backgroundColor: "#FEE2E2",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    icon: {
      fontSize: 30,
    },
    title: {
      color: "#1B241E",
      fontSize: 18,
      fontWeight: "800",
      textAlign: "center",
      marginBottom: 8,
    },
    message: {
      color: "#6B7280",
      fontSize: 14,
      textAlign: "center",
      marginBottom: 20,
      lineHeight: 20,
    },
    actions: {
      flexDirection: "row",
      gap: 10,
      width: "100%",
      marginBottom: 12,
    },
    unplugButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: "#FEE2E2",
      borderWidth: 1.5,
      borderColor: "#7F1D1D",
      alignItems: "center",
    },
    unplugText: {
      color: "#7F1D1D",
      fontSize: 14,
      fontWeight: "800",
    },
    cutoffButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: "center",
    },
    cutoffText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "800",
    },
    cancelButton: {
      paddingVertical: 10,
      alignItems: "center",
    },
    cancelText: {
      color: "#6B7280",
      fontSize: 13,
      fontWeight: "700",
    },
  });

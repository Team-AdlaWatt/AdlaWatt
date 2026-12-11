import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import AppText from "@/components/ui/AppText";

type UnpluggedPopupModalProps = {
  visible: boolean;
  electronicsName: string;
  onClose: () => void;
  onConfirm: () => void;
};

/**
 * Electronics Unplugged popup modal — matches the prototype design.
 * Confirms an electronics was unplugged, with dismiss / confirm actions.
 */
export default function UnpluggedPopupModal({
  visible,
  electronicsName,
  onClose,
  onConfirm,
}: UnpluggedPopupModalProps) {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleConfirm = useCallback(() => {
    onConfirm();
  }, [onConfirm]);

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
            <Ionicons name="power-outline" size={30} color={colors.primary} />
          </View>
          <AppText style={styles.title}>
            {t("dashboard.unpluggedModal.title", {
              defaultValue: "Electronics Removed",
            })}
          </AppText>
          <AppText style={styles.message}>
            {t("dashboard.unpluggedModal.message", {
              defaultValue:
                "{{name}} was removed from Currently Plugged In and can be re-added from Recent. Nothing was permanently deleted or physically disconnected.",
              name: electronicsName,
            })}
          </AppText>
          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              style={styles.dismissButton}
            >
              <AppText style={styles.dismissText}>
                {t("dashboard.unpluggedModal.dismiss", {
                  defaultValue: "Dismiss",
                })}
              </AppText>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              style={styles.confirmButton}
            >
              <AppText style={styles.confirmText}>
                {t("dashboard.unpluggedModal.confirm", {
                  defaultValue: "Confirm",
                })}
              </AppText>
            </Pressable>
          </View>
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
      backgroundColor: "rgba(11, 122, 75, 0.10)",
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
    },
    dismissButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: "#FFFFFF",
      borderWidth: 1.5,
      borderColor: "#E5E7EB",
      alignItems: "center",
    },
    dismissText: {
      color: "#374151",
      fontSize: 14,
      fontWeight: "700",
    },
    confirmButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: "center",
    },
    confirmText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "800",
    },
  });

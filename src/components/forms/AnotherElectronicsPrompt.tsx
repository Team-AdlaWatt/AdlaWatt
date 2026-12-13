import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import AppText from "@/components/ui/AppText";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { formatWatts } from "@/utils/formatWatts";

// ============================================================
// "DID YOU PLUG ANOTHER ELECTRONICS?"
//
// Shown when the stable outlet load rises above the last
// acknowledged level. Yes opens the mandatory registration
// panel for the new electronics; No adds the extra watts to
// the first registered electronics and re-acknowledges the
// new total (applies again on the next rise).
// ============================================================

type AnotherElectronicsPromptProps = {
  visible: boolean;
  prevTotalW: number;
  newTotalW: number;
  deltaWatts: number;
  onConfirm: () => void;
  onDismiss: () => void;
};

export default function AnotherElectronicsPrompt({
  visible,
  prevTotalW,
  newTotalW,
  deltaWatts,
  onConfirm,
  onDismiss,
}: AnotherElectronicsPromptProps) {
  const colors = useAppColors();
  const styles = useMemo(
    () => createStyles(colors),
    [colors],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText style={styles.eyebrow}>
                Load Changed
              </AppText>
              <AppText style={styles.title}>
                Did you plug another electronics?
              </AppText>
            </View>
            <View style={styles.deltaBadge}>
              <AppText style={styles.deltaBadgeText}>
                {`+${formatWatts(deltaWatts)}`}
              </AppText>
            </View>
          </View>

          <View style={styles.body}>
            <AppText style={styles.reading}>
              {`Load jumped ${formatWatts(prevTotalW)} → ${formatWatts(newTotalW)}.`}
            </AppText>
            <AppText style={styles.hint}>
              Answer Yes to register the new electronics. Answer No to
              add the extra watts to your first registered electronics.
            </AppText>

            <View style={styles.actions}>
              <Pressable
                onPress={onDismiss}
                style={styles.noButton}
                accessibilityRole="button"
                accessibilityLabel="No, add to first electronics"
              >
                <AppText style={styles.noText}>
                  <Ionicons
                    name="close-outline"
                    size={14}
                    color={colors.text}
                  />{" "}
                  No, add to first electronics
                </AppText>
              </Pressable>
              <Pressable
                onPress={onConfirm}
                style={styles.yesButton}
                accessibilityRole="button"
                accessibilityLabel="Yes, register it"
              >
                <AppText style={styles.yesText}>
                  <Ionicons
                    name="add-circle-outline"
                    size={14}
                    color={colors.onPrimary}
                  />{" "}
                  Yes, register it
                </AppText>
              </Pressable>
            </View>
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
      backgroundColor: colors.overlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    container: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: colors.primary,
      overflow: "hidden",
      width: "100%",
      maxWidth: 420,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      backgroundColor: colors.headerBackground,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    headerText: { flex: 1, minWidth: 0 },
    eyebrow: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "800",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    title: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "800",
      marginTop: 2,
    },
    deltaBadge: {
      backgroundColor: colors.error,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    deltaBadgeText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "800",
    },
    body: { padding: 16, gap: 10 },
    reading: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "800",
    },
    hint: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 17,
    },
    actions: { gap: 8, paddingTop: 4 },
    noButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.dashboard.gridBorder,
      borderRadius: 12,
      paddingVertical: 10,
      alignItems: "center",
    },
    noText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
    },
    yesButton: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 10,
      alignItems: "center",
    },
    yesText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "800",
    },
  });

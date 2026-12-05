import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import AppText from "@/components/ui/AppText";

type PlugInLoadModalProps = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    watts: number;
    area: string;
  }) => void;
};

const QUICK_FILLS: Array<{
  label: string;
  watts: number;
  area: string;
}> = [
  { label: "Fan (50W)", watts: 50, area: "Living Room" },
  { label: "Light (10W)", watts: 10, area: "Bedroom" },
  { label: "TV (100W)", watts: 100, area: "Living Room" },
  { label: "Fridge (150W)", watts: 150, area: "Kitchen" },
];

const AREAS = ["Living Room", "Kitchen", "Bedroom", "Bathroom"];

export default function PlugInLoadModal({
  visible,
  onClose,
  onSubmit,
}: PlugInLoadModalProps) {
  const { t } = useTranslation();
  const colors = useAppColors();

  const [name, setName] = useState("");
  const [wattsStr, setWattsStr] = useState("");
  const [area, setArea] = useState(AREAS[0]);

  const watts = Number(wattsStr) || 0;
  const wattsValid = watts > 0 && watts <= 3000;

  const handleQuickFill = useCallback((item: typeof QUICK_FILLS[number]) => {
    setName(item.label);
    setWattsStr(String(item.watts));
    setArea(item.area);
  }, []);

  const handleSubmit = useCallback(() => {
    if (!name.trim() || !wattsValid) return;
    onSubmit({ name: name.trim(), watts, area });
  }, [name, watts, wattsValid, onSubmit]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Text style={styles.icon}>âš¡</Text>
            </View>
            <View style={styles.titleWrap}>
              <AppText style={styles.title}>
                {t("dashboard.plugInModal.title", {
                  defaultValue: "Plug-In Load Detected",
                })}
              </AppText>
              <AppText style={styles.subtitle}>
                {t("dashboard.plugInModal.subtitle", {
                  defaultValue:
                    "A new electronics has been detected. Please confirm details before it is added to the system.",
                })}
              </AppText>
            </View>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.fieldRow}>
              <AppText style={styles.fieldLabel}>
                {t("dashboard.plugInModal.electronicsName", {
                  defaultValue: "Electronics Name",
                })}
              </AppText>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder={t("dashboard.plugInModal.enterName", {
                  defaultValue: "e.g. Ceiling Fan",
                })}
                placeholderTextColor={colors.onSurfaceMuted}
              />
            </View>
            <View style={styles.fieldRow}>
              <AppText style={styles.fieldLabel}>
                {t("dashboard.plugInModal.watts", {
                  defaultValue: "Power (Watts)",
                })}
              </AppText>
              <TextInput
                style={styles.input}
                value={wattsStr}
                onChangeText={setWattsStr}
                keyboardType="numeric"
                placeholder={t("dashboard.plugInModal.enterWatts", {
                  defaultValue: "e.g. 50",
                })}
                placeholderTextColor={colors.onSurfaceMuted}
              />
            </View>
            <View style={styles.fieldRow}>
              <AppText style={styles.fieldLabel}>
                {t("dashboard.plugInModal.area", {
                  defaultValue: "Area / Room",
                })}
              </AppText>
              <View style={styles.areaChipRow}>
                {AREAS.map((a) => (
                  <Pressable
                    key={a}
                    onPress={() => setArea(a)}
                    style={{
                      ...styles.areaChip,
                      ...(area === a
                        ? { backgroundColor: colors.primary, borderColor: colors.primary }
                        : {}),
                    }}
                  >
                    <AppText
                      style={{
                        ...styles.areaChipText,
                        ...(area === a ? { color: colors.onPrimary } : {}),
                      }}
                    >
                      {a}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.fieldRow}>
              <AppText style={styles.fieldLabel}>
                {t("dashboard.plugInModal.quickFill", {
                  defaultValue: "Quick Fill",
                })}
              </AppText>
              <View style={styles.quickFillRow}>
                {QUICK_FILLS.map((item) => (
                  <Pressable
                    key={item.label}
                    onPress={() => handleQuickFill(item)}
                    style={styles.quickFillChip}
                  >
                    <AppText style={styles.quickFillChipText}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.safetyRow}>
              <AppText style={styles.safetyLabel}>
                {t("dashboard.plugInModal.safety", {
                  defaultValue: "Safety Assessment",
                })}
              </AppText>
              <View style={styles.badgeWrap}>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: wattsValid
                        ? "#E4EAD9"
                        : "#FEE2E2",
                      borderColor: wattsValid
                        ? "#14532D"
                        : "#7F1D1D",
                    },
                  ]}
                >
                  <AppText style={styles.badgeText}>
                    {wattsValid
                      ? t("dashboard.plugInModal.safe", {
                          defaultValue: "Safe to add",
                        })
                      : t("dashboard.plugInModal.invalidWatts", {
                          defaultValue: "Invalid wattage",
                        })}
                  </AppText>
                </View>
              </View>
            </View>
          </ScrollView>
          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelButton}>
              <AppText style={styles.cancelText}>
                {t("dashboard.plugInModal.cancel", {
                  defaultValue: "Cancel",
                })}
              </AppText>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={!name.trim() || !wattsValid}
              style={[
                styles.submitButton,
                !(name.trim() && wattsValid) && styles.submitDisabled,
              ]}
            >
              <AppText style={styles.submitText}>
                {t("dashboard.plugInModal.submit", {
                  defaultValue: "Add Electronics",
                })}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    justifyContent: "flex-end",
    padding: 16,
  },
  container: {
    backgroundColor: "#FAF8F0",
    borderRadius: 24,
    padding: 20,
    maxHeight: "85%",
    width: "100%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(11, 122, 75, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    fontSize: 22,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    color: "#1B241E",
    fontSize: 18,
    fontWeight: "800",
  },
  subtitle: {
    color: "#6B7280",
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  fieldRow: {
    marginBottom: 14,
  },
  fieldLabel: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#1B241E",
    fontSize: 14,
  },
  areaChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  areaChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  areaChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  quickFillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickFillChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
  },
  quickFillChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#374151",
  },
  safetyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  safetyLabel: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "700",
  },
  badgeWrap: {
    flex: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "800",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  cancelText: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "700",
  },
  submitButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#00805A",
    alignItems: "center",
  },
  submitDisabled: {
    backgroundColor: "#9CA3AF",
    borderColor: "#9CA3AF",
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});

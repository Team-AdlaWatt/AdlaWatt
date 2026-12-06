import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import OverloadModal from "@/components/forms/OverloadModal";
import MandatoryRegisterPanel, {
  type AdviceLevel,
  type MandatoryRegisterPayload,
  type PlugInDetection,
} from "@/components/forms/MandatoryRegisterPanel";
import AppText from "@/components/ui/AppText";
import { Card } from "@/constants/sizing";
import { registerElectronics } from "@/services/electronicsRegistration";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

// ============================================================
// TEMPORARY DEMO CARD (TEST ONLY — no ESP32 firmware needed)
//
// Lets you SEE the two panels one at a time, matching the
// prototype exactly, by simulating hardware events manually:
//   Plug-In Demo        -> simulatePlugIn(45,'Stand Fan')
//                          LOAD_BASELINE_W(6) -> 53W (+45W), 'Stand Fan'
//   Test Forced Overload-> simulateForcedOverload(450,'Rice Cooker')
//                          +450W, 'Rice Cooker'
// `demoMode` is mutually exclusive (ONE panel at a time);
// never both. No database writes. TEMPORARY TEST ONLY — visible
// always (not `__DEV__`); remove this card before release.
// Title card (ScreenHeaderCard) is unaffected.
// ============================================================

type DemoMode = "none" | "mandatory" | "overload";

// Prototype `simulatePlugIn(45, 'Stand Fan')`.
const PLUG_IN_PRESET: PlugInDetection = {
  id: "demo_p_1",
  deltaWatts: 45,
  prevTotal: 8, // prototype 8W inverter-exempt baseline
  newTotal: 53, // prototype 8 -> 53 (+45W)
  suggestedName: "Stand Fan",
};

// Prototype `simulateForcedOverload(450, 'Rice Cooker')`.
const OVERLOAD_PRESET = { name: "Rice Cooker", watts: 450 };

// TEMPORARY — set false / delete to remove this test card.
const TEMP_DEMO_ENABLED = true;

const SAFE_ADVICE: AdviceLevel = { label: "Safe", bg: "#DCFCE7", text: "#166534" };
const noViolation = (): string | null => null;
const safeAdvice = (): AdviceLevel => SAFE_ADVICE;

export type TemporaryDemoCardProps = {
  /** `this device is offline`-safe live values for overload preset. */
  loadW?: number | null;
  soc?: number | null;
  usableWh?: number;
  voltage?: number | null;
  safeMaxW?: number;
  cutoff?: boolean;
};

export default function TemporaryDemoCard(props: TemporaryDemoCardProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [demoMode, setDemoMode] = useState<DemoMode>("none");

  // Temporary test card — always visible (not gated on __DEV__).
  if (!TEMP_DEMO_ENABLED) return null;

  // ONE panel at a time.
  const openMandatory = () => setDemoMode((m) => (m === "mandatory" ? "none" : "mandatory"));
  const openOverload = () => setDemoMode((m) => (m === "overload" ? "none" : "overload"));
  const close = () => setDemoMode("none");

  // Prototype `simulateForcedOverload(450,'Rice Cooker')`.
  const totalLoadW = Math.max(0, (props.loadW ?? 0)) + (demoMode === "overload" ? OVERLOAD_PRESET.watts : 0);
  const safeMaxW = props.safeMaxW ?? 0;
  const usableWh = props.usableWh ?? 0;
  const voltage = props.voltage ?? 0;
  const minsLeft = usableWh > 0 && totalLoadW > 0 ? Math.max(1, Math.round((usableWh / totalLoadW) * 60)) : 0;
  const ampsFromBattery = voltage > 0 ? (totalLoadW / voltage).toFixed(1) : "—";
  const overloadReason = `You plugged in ${OVERLOAD_PRESET.name} (${OVERLOAD_PRESET.watts} W), pushing total load to ${Math.round(totalLoadW)} W. Total ${Math.round(totalLoadW)}W exceeds safe limit (${safeMaxW}W${props.soc != null ? ` at ${Math.round(props.soc)}% SoC` : ""})!`;
  const consequence1 = props.cutoff
    ? "Battery is ALREADY at 20% cutoff — cannot be used!"
    : `Battery will hit 20% cutoff in just ${minsLeft} minutes!`;
  const consequence2 = `Drawing ${ampsFromBattery} A from battery bank — heats cells & inverter!`;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Ionicons name="play-circle-outline" size={18} color={colors.text} />
        <AppText variant="body" style={styles.title} numberOfLines={1}>
          Temporary Demo
        </AppText>
        <View style={styles.devTag}>
          <AppText style={styles.devTagText}>TEST</AppText>
        </View>
      </View>
      <AppText variant="caption" style={styles.subtitle}>
        No ESP32 — simulate hardware events. See one panel at a time.
      </AppText>

      <View style={styles.actions}>
        <Pressable
          onPress={openMandatory}
          style={[styles.btn, demoMode === "mandatory" ? styles.btnActiveGreen : styles.btnGreen, styles.btnFlex]}
          accessibilityRole="button"
          accessibilityState={{ selected: demoMode === "mandatory" }}
          accessibilityLabel="Plug-In Demo. Simulate plug-in 45W Stand Fan. Show Mandatory Register Electronics panel."
        >
          <Ionicons name="flash-outline" size={14} color="#FFFFFF" />
          <AppText style={styles.btnText}>Plug-In Demo</AppText>
        </Pressable>
        <Pressable
          onPress={openOverload}
          style={[styles.btn, demoMode === "overload" ? styles.btnActiveRed : styles.btnRed, styles.btnFlex]}
          accessibilityRole="button"
          accessibilityState={{ selected: demoMode === "overload" }}
          accessibilityLabel="Test Forced Overload. Simulate 450W Rice Cooker. Show Overload Detected panel."
        >
          <Ionicons name="warning-outline" size={14} color="#FFFFFF" />
          <AppText style={styles.btnText}>Test Forced Overload</AppText>
        </Pressable>
        {demoMode !== "none" ? (
          <Pressable onPress={close} style={[styles.btn, styles.btnGhost]} accessibilityRole="button" accessibilityLabel="Reset demo">
            <AppText style={styles.btnGhostText}>Reset</AppText>
          </Pressable>
        ) : null}
      </View>

      {/* ONE AT A TIME */}
      <MandatoryRegisterPanel
        visible={demoMode === "mandatory"}
        detection={PLUG_IN_PRESET}
        queueCount={1}
        capacityViolationFor={noViolation}
        adviceFor={safeAdvice}
        onSubmit={(payload: MandatoryRegisterPayload) => {
          close();                                          // hide panel
          void registerElectronics(payload);                // SHARED -> `electronics` (same as actual)
        }}
        onMinimize={close}
      />
      <OverloadModal
        visible={demoMode === "overload"}
        onClose={close}
        onUnplug={close}
        onCutoff={close}
        electronicsName={OVERLOAD_PRESET.name}
        watts={OVERLOAD_PRESET.watts}
        totalLoadW={totalLoadW}
        reason={overloadReason}
        consequence1={consequence1}
        consequence2={consequence2}
      />
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.dashboard.cardBorder,
      borderRadius: 16,
      padding: Card.paddingCompact,
      gap: 8,
      marginBottom: Card.gap,
    },
    headerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    title: { color: colors.text, fontWeight: "700", flexShrink: 1 },
    devTag: { backgroundColor: "#FEF3C7", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginLeft: "auto" },
    devTagText: { fontSize: 12, fontWeight: "800", color: "#92400E" },
    subtitle: { color: colors.textSecondary, fontSize: 12 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, minHeight: 44 },
    btnFlex: { flex: 1, minWidth: 140 },
    btnGreen: { backgroundColor: "#0B7A4B" },
    btnActiveGreen: { backgroundColor: "#14532D" },
    btnRed: { backgroundColor: "#DC2626" },
    btnActiveRed: { backgroundColor: "#7F1D1D" },
    btnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
    btnGhost: { borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.surface },
    btnGhostText: { fontSize: 12, fontWeight: "800", color: colors.text },
  });

import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useMemo, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import AppText from "@/components/ui/AppText";
import {
  CATALOG_IMAGES,
  GIVEN_CATALOG,
  type CatalogItem,
} from "@/constants/electronicsCatalog";

// ============================================================
// MANDATORY REGISTER ELECTRONICS PANEL
//
// Faithful React Native port of the prototype's mandatory
// plug-in panel (#plugModal in adlawatt_prototype.html):
//   "Mandatory • Cannot Skip" header + +N W delta badge,
//   Plug-In Load Detected (> 8W), active-load X -> Y (+Z),
//   advice preview pill, capacity limit alert, Appliance Name,
//   Exact Watts, Room / Area, Appliance Image, Save & Track,
//   Minimize (auto-returns in 10s) + pending queue label.
//
// The only prototype element intentionally omitted is "Quick icon".
// No close / cancel / skip path exists (mandatory).
// ============================================================

export type PlugInDetection = {
  id: string;
  deltaWatts: number;
  prevTotal: number;
  newTotal: number;
  suggestedName?: string;
};

export type AdviceLevel = {
  label: string;
  bg: string;
  text: string;
};

export type MandatoryRegisterSource =
  | "detected"
  | "catalog";

export type MandatoryRegisterPayload = {
  name: string;
  /** Exact watts; no min/max. */
  watts: number;
  area: string;
  imageUri?: string | null;
  imageMimeType?: string | null;
  detection: PlugInDetection;
  /** `catalog` = reuse GIVEN_CATALOG item; `detected` = user-entered. */
  source?: MandatoryRegisterSource;
  catalogKey?: string | null;
  appId?: string | null;
};

export type MandatoryRegisterPanelProps = {
  visible: boolean;
  detection: PlugInDetection | null;
  /** Total number of pending detections in the queue. */
  queueCount: number;
  /** Returns a human-readable capacity violation, or null if OK. */
  capacityViolationFor: (watts: number) => string | null;
  /** Advice preview pill (Safe / Caution / Blocked). */
  adviceFor: (watts: number) => AdviceLevel;
  onSubmit: (payload: MandatoryRegisterPayload) => void;
  onMinimize: () => void;
};

const AREAS = ["Living Room", "Bedroom", "Kitchen", "Study / Office"];

// Name quick-fills from the prototype (distinct from, and in
// addition to, excluding "Quick icon").
const QUICK_NAMES = ["Stand Fan", "Laptop Charger", "LED Work Lamp", "LED Smart TV"];

const GREEN = "#0B7A4B";
const GOLD = "#E5B80B";
const CARD = "#FAF8F0";
const BORDER = "#D5CCA8";
const TEXT = "#1B241E";
const MUTED = "#525D55";
const RED = "#DC2626";
const RED_BG = "#FEE2E2";
const RED_TEXT = "#991B1B";

const MAX_WATTS = 720; // DB `electronics_watts_check`: watts > 0 AND watts <= 720.

export default function MandatoryRegisterPanel({
  visible,
  detection,
  queueCount,
  capacityViolationFor,
  adviceFor,
  onSubmit,
  onMinimize,
}: MandatoryRegisterPanelProps) {
  if (!detection) return null;

  const queueLabel = queueCount > 1 ? `1 of ${queueCount} waiting` : "Required";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onMinimize}>
      <View style={styles.backdrop}>
        <View style={styles.container}>
          {/* HEADER */}
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View style={styles.headerBadges}>
                <View style={styles.mandatoryBadge}>
                  <AppText style={styles.mandatoryBadgeText}>Mandatory • Cannot Skip</AppText>
                </View>
                <AppText style={styles.queueLabel}>{queueLabel}</AppText>
              </View>
              <AppText style={styles.title}>Plug-In Load Detected (&gt; 8W)</AppText>
            </View>
            <View style={styles.deltaBadge}>
              <AppText style={styles.deltaBadgeText}>{`+${detection.deltaWatts} W`}</AppText>
            </View>
          </View>

          <RegisterForm
            key={detection.id}
            detection={detection}
            capacityViolationFor={capacityViolationFor}
            adviceFor={adviceFor}
            onSubmit={onSubmit}
            onMinimize={onMinimize}
          />
        </View>
      </View>
    </Modal>
  );
}

// Inner form keyed by detection.id so each new pending
// plug-in gets a fresh form without a reset-in-effect.
function RegisterForm({
  detection,
  capacityViolationFor,
  adviceFor,
  onSubmit,
  onMinimize,
}: {
  detection: PlugInDetection;
  capacityViolationFor: (watts: number) => string | null;
  adviceFor: (watts: number) => AdviceLevel;
  onSubmit: (payload: MandatoryRegisterPayload) => void;
  onMinimize: () => void;
}) {
  const [name, setName] = useState(detection.suggestedName ?? "");
  const [wattsStr, setWattsStr] = useState(String(detection.deltaWatts));
  const [area, setArea] = useState<string>(AREAS[0]);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [catalogKey, setCatalogKey] = useState<string | null>(null);
  const [source, setSource] = useState<MandatoryRegisterSource>("detected");

  const watts = useMemo(() => {
    const n = Number(wattsStr);
    return Number.isFinite(n) ? n : 0;
  }, [wattsStr]);

  const violation = watts > 0 ? capacityViolationFor(watts) : null;
  const advice = watts > 0 ? adviceFor(watts) : null;
  const canSubmit = name.trim().length > 0 && watts > 0 && watts <= MAX_WATTS && !violation;

  const selectedCatalogImage = catalogKey
    ? CATALOG_IMAGES[catalogKey] ?? null
    : null;

  const applyCatalog = useCallback((item: CatalogItem) => {
    setSource("catalog");
    setCatalogKey(item.key);
    setName(item.name);
    setWattsStr(String(item.watts));
    setArea(item.uiArea);
    setImageUri(null);
    setImageMimeType(null);
    setFormError(null);
  }, []);

  const clearCatalog = useCallback(() => {
    setSource("detected");
    setCatalogKey(null);
  }, []);

  const handlePickImage = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        // SDK57: MediaTypeOptions deprecated — string array.
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;
      setImageUri(asset.uri);
      setImageMimeType(asset.mimeType ?? null);
    } catch {
      // ignore picker errors; image is optional
    }
  }, []);

  const handleSubmit = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed || !(watts > 0)) {
      setFormError("Enter name and exact watts.");
      return;
    }
    if (watts > MAX_WATTS) {
      setFormError(`Watts must be at most ${MAX_WATTS}.`);
      return;
    }
    const v = capacityViolationFor(watts);
    if (v) {
      setFormError(v);
      return;
    }
    setFormError(null);
    onSubmit({
      name: trimmed,
      watts,
      area,
      imageUri,
      imageMimeType,
      detection,
      source,
      catalogKey,
      appId: null,
    });
  }, [name, watts, area, imageUri, imageMimeType, capacityViolationFor, onSubmit, detection, source, catalogKey]);

  const shownError = formError ?? violation ?? null;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.form}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* ACTIVE LOAD INFO + ADVICE PREVIEW */}
      <View style={styles.infoRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={styles.infoLabel}>Active Load Above 8W Inverter Baseline</AppText>
          <AppText style={styles.infoValue}>
            {`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}
          </AppText>
        </View>
        {advice ? (
          <View style={[styles.advicePill, { backgroundColor: advice.bg }]}>
            <AppText style={[styles.advicePillText, { color: advice.text }]} numberOfLines={1}>
              {advice.label}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* CAPACITY LIMIT ALERT */}
      {shownError ? (
        <View style={styles.limitAlert}>
          <AppText style={styles.limitAlertText}>{shownError}</AppText>
        </View>
      ) : null}

      {/* CATALOG OR DETECTED */}
      <View style={styles.catalogSection}>
        <View style={styles.catalogHeaderRow}>
          <AppText style={styles.fieldLabel}>Choose Appliance</AppText>
          <View style={styles.sourceTabs}>
            <Pressable
              onPress={() => { clearCatalog(); }}
              style={[styles.sourceTab, source === "detected" ? styles.sourceTabActive : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: source === "detected" }}
              accessibilityLabel="Use detected electronics"
            >
              <AppText style={styles.sourceTabText}>Detected</AppText>
            </Pressable>
            <Pressable
              onPress={() => { setSource("catalog"); }}
              style={[styles.sourceTab, source === "catalog" ? styles.sourceTabActive : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: source === "catalog" }}
              accessibilityLabel="Scroll and select catalog electronics"
            >
              <AppText style={styles.sourceTabText}>Catalog</AppText>
            </Pressable>
          </View>
        </View>

        {source === "catalog" ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator
            style={styles.catalogScroll}
            contentContainerStyle={styles.catalogList}
          >
            {GIVEN_CATALOG.map((item) => {
              const active = catalogKey === item.key;
              const image = CATALOG_IMAGES[item.key];
              return (
                <Pressable
                  key={item.key}
                  onPress={() => applyCatalog(item)}
                  style={[styles.catalogItem, active ? styles.catalogItemActive : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${item.name}, exact ${item.watts} watts, ${item.uiArea}`}
                >
                  <View style={styles.catalogImageWrap}>
                    {image ? (
                      <Image source={image} style={styles.catalogImage} resizeMode="contain" />
                    ) : (
                      <AppText style={styles.noPhoto}>No image</AppText>
                    )}
                  </View>
                  <AppText style={styles.catalogName} numberOfLines={2}>{item.name}</AppText>
                  <AppText style={styles.catalogWatts}>{`${item.watts} W`}</AppText>
                  <AppText style={styles.catalogArea} numberOfLines={1}>{item.uiArea}</AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* APPLIANCE NAME */}
      <View>
        <AppText style={styles.fieldLabel}>
          Appliance Name <AppText style={styles.required}>*</AppText>
        </AppText>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={(text) => { clearCatalog(); setName(text); }}
          placeholder="e.g., Stand Fan, Laptop, TV"
          placeholderTextColor="#6B7280"
          accessibilityLabel="Appliance Name"
        />
        <View style={styles.quickNamesRow}>
          {QUICK_NAMES.map((qn) => (
            <Pressable
              key={qn}
              onPress={() => { clearCatalog(); setName(qn); }}
              style={styles.quickNameChip}
              accessibilityRole="button"
              accessibilityLabel={`Use name ${qn}`}
            >
              <AppText style={styles.quickNameText}>{qn}</AppText>
            </Pressable>
          ))}
        </View>
      </View>

      {/* EXACT WATTS + ROOM / AREA */}
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>
            Exact Watts (W) <AppText style={styles.required}>*</AppText>
          </AppText>
          <TextInput
            style={[styles.input, styles.inputBold]}
            value={wattsStr}
            onChangeText={(text) => { clearCatalog(); setWattsStr(text); }}
            keyboardType="numeric"
            placeholder="W"
            placeholderTextColor="#6B7280"
            accessibilityLabel="Exact Watts"
          />
          <AppText style={styles.hint}>{`Detected: +${detection.deltaWatts} W`}</AppText>
        </View>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Room / Area</AppText>
          <View style={styles.areaWrap}>
            {AREAS.map((a) => {
              const active = area === a;
              return (
                <Pressable
                  key={a}
                  onPress={() => setArea(a)}
                  style={[styles.areaChip, active ? styles.areaChipActive : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Area ${a}`}
                >
                  <AppText style={[styles.areaChipText, active ? styles.areaChipTextActive : null]}>
                    {a}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* APPLIANCE IMAGE */}
      <View>
        <AppText style={styles.fieldLabel}>Appliance Image</AppText>
        <View style={styles.imageRow}>
          <View style={styles.imagePreview}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.imagePreviewImg} resizeMode="cover" />
            ) : selectedCatalogImage ? (
              <Image source={selectedCatalogImage} style={styles.imagePreviewImg} resizeMode="contain" />
            ) : (
              <AppText style={styles.noPhoto}>No photo</AppText>
            )}
          </View>
          <Pressable
            onPress={() => void handlePickImage()}
            style={styles.uploadBtn}
            accessibilityRole="button"
            accessibilityLabel="Upload Photo"
          >
            <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
            <AppText style={styles.uploadBtnText}>Upload Photo</AppText>
          </Pressable>
        </View>
      </View>

      {/* ACTIONS */}
      <View style={styles.actions}>
        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={[styles.submitBtn, !canSubmit ? styles.submitDisabled : null]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
          accessibilityLabel="Save and Track Appliance"
        >
          <AppText style={styles.submitText}>Save &amp; Track Appliance</AppText>
        </Pressable>
        <Pressable
          onPress={onMinimize}
          style={styles.minimizeBtn}
          accessibilityRole="button"
          accessibilityLabel="Minimize, auto-returns in 10 seconds"
        >
          <AppText style={styles.minimizeText}>Minimize (Auto-returns in 10s)</AppText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    justifyContent: "center",
    padding: 12,
  },
  container: {
    backgroundColor: CARD,
    borderWidth: 2,
    borderColor: GREEN,
    borderRadius: 16,
    overflow: "hidden",
    maxHeight: "92%",
    width: "100%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: GREEN,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerText: { flex: 1, minWidth: 0 },
  headerBadges: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  mandatoryBadge: {
    backgroundColor: GOLD,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  mandatoryBadgeText: { color: TEXT, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  queueLabel: { color: "rgba(255,255,255,0.9)", fontSize: 12 },
  title: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", marginTop: 4 },
  deltaBadge: { backgroundColor: RED, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  deltaBadgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },

  scroll: { flexShrink: 1 },
  form: { padding: 16, gap: 12 },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#EFE9D2",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    padding: 10,
  },
  infoLabel: { color: "#525D55", fontSize: 12, fontWeight: "600" },
  infoValue: { color: TEXT, fontSize: 12, fontWeight: "800", marginTop: 2 },
  advicePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 0 },
  advicePillText: { fontSize: 12, fontWeight: "800" },

  catalogSection: { gap: 8 },
  catalogHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sourceTabs: { flexDirection: "row", gap: 6 },
  sourceTab: { borderWidth: 1, borderColor: BORDER, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "#FFFFFF" },
  sourceTabActive: { backgroundColor: GREEN, borderColor: GREEN },
  sourceTabText: { fontSize: 12, fontWeight: "800", color: TEXT },
  catalogScroll: { maxHeight: 150 },
  catalogList: { gap: 8, paddingRight: 8 },
  catalogItem: { width: 112, borderWidth: 1, borderColor: BORDER, borderRadius: 12, padding: 8, backgroundColor: "#FFFFFF", gap: 4 },
  catalogItemActive: { borderColor: GREEN, backgroundColor: "#F0FDF4" },
  catalogImageWrap: { height: 48, alignItems: "center", justifyContent: "center" },
  catalogImage: { width: 44, height: 44 },
  catalogName: { color: TEXT, fontSize: 12, fontWeight: "800", lineHeight: 14 },
  catalogWatts: { color: GREEN, fontSize: 12, fontWeight: "800" },
  catalogArea: { color: MUTED, fontSize: 12 },
  limitAlert: {
    backgroundColor: RED_BG,
    borderWidth: 1,
    borderColor: RED,
    borderRadius: 12,
    padding: 10,
  },
  limitAlertText: { color: RED_TEXT, fontSize: 12, fontWeight: "800" },

  fieldLabel: { color: TEXT, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  required: { color: RED },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: GREEN,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: TEXT,
  },
  inputBold: { fontWeight: "800" },
  hint: { color: MUTED, fontSize: 12, marginTop: 2 },

  quickNamesRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  quickNameChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GREEN,
    backgroundColor: "#FFFFFF",
  },
  quickNameText: { color: GREEN, fontSize: 12 },

  gridRow: { flexDirection: "row", gap: 10 },
  gridCol: { flex: 1, minWidth: 0 },

  areaWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  areaChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  areaChipActive: { backgroundColor: GREEN, borderColor: GREEN },
  areaChipText: { fontSize: 12, fontWeight: "600", color: TEXT },
  areaChipTextActive: { color: "#FFFFFF" },

  imageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  imagePreview: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: GREEN,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    flexShrink: 0,
  },
  imagePreviewImg: { width: "100%", height: "100%" },
  noPhoto: { fontSize: 12, color: "#6B7280", textAlign: "center", paddingHorizontal: 4 },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  uploadBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },

  actions: { gap: 8, paddingTop: 4 },
  submitBtn: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  minimizeBtn: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#D97706",
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: "center",
  },
  minimizeText: { color: "#92400E", fontSize: 12, fontWeight: "600" },
});

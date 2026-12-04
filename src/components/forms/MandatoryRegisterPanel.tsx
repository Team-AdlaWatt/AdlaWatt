import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { DropdownModal, RadioOptionRow } from "@/components/ui/DropdownModal";
import { CATALOG_IMAGES, CUSTOM_AREA, GIVEN_CATALOG, type CatalogItem } from "@/constants/electronicsCatalog";

// ============================================================
// MANDATORY REGISTER ELECTRONICS PANEL
//
// Prototype #plugModal port + strict inputs (no inline warnings).
// SAME panel + SAME onSubmit -> `electronics` registration for
// BOTH actual detected plug-ins AND temporary demo simulation.
// "Electronics", not "Appliances". No Quick icon. No skip.
// ============================================================

export type PlugInDetection = {
  id: string;
  deltaWatts: number;
  prevTotal: number;
  newTotal: number;
  suggestedName?: string;
  /** Live `monitoring.current_load` (`INA219 Load Side battery load`), exact, NOT previous. */
  currentLoadW?: number;
};

export type AdviceLevel = { label: string; bg: string; text: string };
export type MandatoryRegisterSource = "detected" | "catalog";

export type MandatoryRegisterPayload = {
  name: string;
  /** Exact watts; no min/max; 1..720 + capacity-checked. */
  watts: number;
  /** Mandatory free-text area; DB `area`. */
  area: string;
  imageUri?: string | null;
  imageMimeType?: string | null;
  /** Null => use default `adlawatt-icon`, upload to `image_url`. */
  useDefaultImage?: boolean;
  detection: PlugInDetection;
  source?: MandatoryRegisterSource;
  catalogKey?: string | null;
  appId?: string | null;
};

export type MandatoryRegisterPanelProps = {
  visible: boolean;
  detection: PlugInDetection | null;
  queueCount: number;
  capacityViolationFor: (watts: number) => string | null;
  adviceFor: (watts: number) => AdviceLevel;
  /** Live `monitoring.current_load`, exact value, NOT previous. */
  currentLoadW?: number | null;
  onSubmit: (payload: MandatoryRegisterPayload) => void;
  onMinimize: () => void;
};

// Strict electronics-name: readable chars + numbers, no control/emoji,
// not more than 3 words, max 40 chars.
const NAME_MAX = 40;
const NAME_MAX_WORDS = 3;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '&.\-/]*$/u;

// Watts: numeric only, 1..720 (DB `electronics_watts_check`).
const MAX_WATTS = 720;

// Minimize auto-returns in 10 seconds.
const MINIMIZE_REOPEN_MS = 10_000;

const GREEN = "#0B7A4B";
const GOLD = "#E5B80B";
const CARD = "#FAF8F0";
const BORDER = "#D5CCA8";
const TEXT = "#1B241E";
const RED = "#DC2626";
const DIVIDER = "#EFE9D2";

function sanitizeName(raw: string): string {
  // Keep only readable characters/numbers; collapse spaces; strip emoji/control.
  let out = "";
  for (const ch of raw) {
    if (/[\p{L}\p{N} '&.\-/]/u.test(ch)) out += ch;
  }
  out = out.replace(/\s+/g, " ");
  return out.slice(0, NAME_MAX);
}

function nameValid(name: string): boolean {
  const t = name.trim();
  if (t.length < 1 || t.length > NAME_MAX) return false;
  if (t.split(/\s+/).filter(Boolean).length > NAME_MAX_WORDS) return false;
  return NAME_PATTERN.test(t);
}

function sanitizeWatts(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const firstDot = cleaned.indexOf(".");
  let res = cleaned;
  if (firstDot !== -1) {
    res = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, "");
  }
  return res;
}

function clampWattsStr(raw: string, max: number): string {
  const s = sanitizeWatts(raw);
  if (s === "" || s === ".") return s;
  const n = Number(s);
  if (Number.isFinite(n) && n > max) return String(max);
  return s;
}

// `+N W` = live `monitoring.current_load`, exact, NOT previous value.
function detectedWattsPill(d: PlugInDetection, currentLoadW: number | null | undefined): number {
  const v = typeof currentLoadW === "number" && Number.isFinite(currentLoadW) ? currentLoadW : d.currentLoadW;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return d.newTotal;
}

// Catalog areas from `GIVEN_CATALOG`, plus `CUSTOM_AREA`.
const AREA_OPTIONS: string[] = Array.from(new Set([...GIVEN_CATALOG.map((c) => c.uiArea), CUSTOM_AREA]));

const DEFAULT_IMAGE = require("@/assets/images/adlawatt-icon.png");

export default function MandatoryRegisterPanel({
  visible,
  detection,
  queueCount,
  capacityViolationFor,
  adviceFor,
  currentLoadW,
  onSubmit,
  onMinimize,
}: MandatoryRegisterPanelProps) {
  const [minimized, setMinimized] = useState(false);
  const reopenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearReopen = useCallback(() => {
    if (reopenTimerRef.current) { clearTimeout(reopenTimerRef.current); reopenTimerRef.current = null; }
  }, []);

  useEffect(() => () => clearReopen(), [clearReopen]);

  const handleMinimize = useCallback(() => {
    clearReopen();
    setMinimized(true);          // hide
    onMinimize();                // notify parent (pending queue banner etc.)
    reopenTimerRef.current = setTimeout(() => {   // auto-return in 10s
      setMinimized(false);
    }, MINIMIZE_REOPEN_MS);
  }, [clearReopen, onMinimize]);

  if (!detection) return null;
  const queueLabel = queueCount > 1 ? `1 of ${queueCount} waiting` : "Required";
  const pill = detectedWattsPill(detection, currentLoadW);

  return (
    <Modal visible={visible && !minimized} transparent animationType="slide" onRequestClose={handleMinimize}>
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View style={styles.headerBadges}>
                <View style={styles.mandatoryBadge}>
                  <AppText style={styles.mandatoryBadgeText}>Mandatory • Cannot Skip</AppText>
                </View>
                <AppText style={styles.queueLabel}>{queueLabel}</AppText>
              </View>
              <AppText style={styles.title}>Electronics Detected (&gt; 8W)</AppText>
            </View>
            <View style={styles.deltaBadge}>
              <AppText style={styles.deltaBadgeText}>{`+${round(pill)} W`}</AppText>
            </View>
          </View>

          <RegisterForm
            key={detection.id}
            detection={detection}
            capacityViolationFor={capacityViolationFor}
            adviceFor={adviceFor}
            onSubmit={(p) => { clearReopen(); setMinimized(false); onSubmit(p); }}
            onMinimize={handleMinimize}
          />
        </View>
      </View>
    </Modal>
  );
}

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
  const [name, setName] = useState(sanitizeName(detection.suggestedName ?? ""));
  const [wattsStr, setWattsStr] = useState(clampWattsStr(String(detection.deltaWatts), MAX_WATTS));
  const [area, setArea] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [catalogKey, setCatalogKey] = useState<string | null>(null);
  const [source, setSource] = useState<MandatoryRegisterSource>("detected");
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);

  const watts = useMemo(() => {
    const n = Number(wattsStr);
    return Number.isFinite(n) ? n : 0;
  }, [wattsStr]);

  const violation = watts > 0 ? capacityViolationFor(watts) : null;
  const advice = watts > 0 ? adviceFor(watts) : null;

  const areaOk = area.trim().length > 0;
  const nameOk = nameValid(name);
  const wattsOk = watts > 0 && watts <= MAX_WATTS;
  const canSubmit = nameOk && wattsOk && areaOk && !violation; // safe load + strict; NO warning banner

  const selectedCatalogImage = catalogKey ? CATALOG_IMAGES[catalogKey] ?? null : null;
  const previewSource = imageUri ? { uri: imageUri } : selectedCatalogImage ?? DEFAULT_IMAGE;

  const clearCatalog = useCallback(() => { setSource("detected"); setCatalogKey(null); }, []);

  const applyCatalog = useCallback((item: CatalogItem) => {
    setSource("catalog");
    setCatalogKey(item.key);
    setName(sanitizeName(item.name));
    setWattsStr(clampWattsStr(String(item.watts), MAX_WATTS));
    setArea(item.uiArea);
    setImageUri(null);
    setImageMimeType(null);
  }, []);

  const handlePickImage = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;
      setImageUri(asset.uri);
      setImageMimeType(asset.mimeType ?? null);
    } catch { /* image optional; default `adlawatt-icon` used */ }
  }, []);

  const handleSubmit = useCallback(() => {
    if (!canSubmit) return;
    onSubmit({
      name: name.trim(),
      watts,
      area: area.trim(),
      imageUri,
      imageMimeType,
      useDefaultImage: !imageUri && !selectedCatalogImage,
      detection,
      source,
      catalogKey,
      appId: null,
    });
  }, [canSubmit, name, watts, area, imageUri, imageMimeType, selectedCatalogImage, detection, source, catalogKey, onSubmit]);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {/* ACTIVE LOAD INFO + SAFE/UNSAFE */}
      <View style={styles.infoRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={styles.infoLabel}>Active Load Above 8W Inverter Baseline</AppText>
          <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
        </View>
        {advice ? (
          <View style={[styles.advicePill, { backgroundColor: advice.bg }]}>
            <AppText style={[styles.advicePillText, { color: advice.text }]} numberOfLines={1}>{advice.label}</AppText>
          </View>
        ) : null}
      </View>

      {/* CATALOG OR DETECTED */}
      <View style={styles.catalogSection}>
        <View style={styles.catalogHeaderRow}>
          <AppText style={styles.fieldLabel}>Choose Electronics</AppText>
          <View style={styles.sourceTabs}>
            <Pressable onPress={clearCatalog} style={[styles.sourceTab, source === "detected" ? styles.sourceTabActive : null]} accessibilityRole="button" accessibilityState={{ selected: source === "detected" }} accessibilityLabel="Use detected electronics">
              <AppText style={styles.sourceTabText}>Detected</AppText>
            </Pressable>
            <Pressable onPress={() => setSource("catalog")} style={[styles.sourceTab, source === "catalog" ? styles.sourceTabActive : null]} accessibilityRole="button" accessibilityState={{ selected: source === "catalog" }} accessibilityLabel="Scroll and select catalog electronics">
              <AppText style={styles.sourceTabText}>Catalog</AppText>
            </Pressable>
          </View>
        </View>
        {source === "catalog" ? (
          <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator style={styles.catalogScroll} contentContainerStyle={styles.catalogList}>
            {GIVEN_CATALOG.map((item) => {
              const active = catalogKey === item.key;
              const image = CATALOG_IMAGES[item.key];
              return (
                <Pressable key={item.key} onPress={() => applyCatalog(item)} style={[styles.catalogItem, active ? styles.catalogItemActive : null]} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${item.name}, exact ${item.watts} watts, ${item.uiArea}`}>
                  <View style={styles.catalogImageWrap}>{image ? <Image source={image} style={styles.catalogImage} resizeMode="contain" /> : null}</View>
                  <AppText style={styles.catalogName} numberOfLines={2}>{item.name}</AppText>
                  <AppText style={styles.catalogWatts}>{`${item.watts} W`}</AppText>
                  <AppText style={styles.catalogArea} numberOfLines={1}>{item.uiArea}</AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* ELECTRONICS NAME (strict) */}
      <View>
        <AppText style={styles.fieldLabel}>Electronics Name <AppText style={styles.required}>*</AppText></AppText>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={(t) => { clearCatalog(); setName(sanitizeName(t)); }}
          maxLength={NAME_MAX}
          placeholder="e.g., Stand Fan, Laptop, TV"
          placeholderTextColor="#6B7280"
          accessibilityLabel="Electronics Name"
          autoCapitalize="words"
        />
      </View>

      {/* EXACT WATTS + AREA (left / right) */}
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Exact Watts (W) <AppText style={styles.required}>*</AppText></AppText>
          <TextInput
            style={[styles.input, styles.inputBold]}
            value={wattsStr}
            onChangeText={(t) => { clearCatalog(); setWattsStr(clampWattsStr(t, MAX_WATTS)); }}
            keyboardType="numeric"
            maxLength={6}
            placeholder="W"
            placeholderTextColor="#6B7280"
            accessibilityLabel="Exact Watts"
          />
        </View>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Area <AppText style={styles.required}>*</AppText></AppText>
          <Pressable onPress={() => setAreaPickerOpen(true)} style={styles.dropdownTrigger} accessibilityRole="button" accessibilityLabel={`Area ${area || "none"}. Open dropdown`}>
            <AppText style={[styles.dropdownText, area.trim() ? null : styles.dropdownPlaceholder]} numberOfLines={1}>{area.trim() || "Select area"}</AppText>
            <Ionicons name="chevron-down" size={18} color="#6B7280" />
          </Pressable>
          <TextInput
            style={[styles.input, styles.areaInput]}
            value={area}
            onChangeText={setArea}
            placeholder="Or type a specific area"
            placeholderTextColor="#6B7280"
            accessibilityLabel="Area"
            maxLength={NAME_MAX}
          />
        </View>
      </View>

      {/* DIVIDER between electronics info form and image */}
      <View style={styles.divider} />

      {/* ELECTRONICS IMAGE */}
      <View>
        <AppText style={styles.fieldLabel}>Electronics Image</AppText>
        <View style={styles.imageRow}>
          <View style={styles.imagePreview}>
            <Image source={previewSource} style={styles.imagePreviewImg} resizeMode="contain" />
          </View>
          <Pressable onPress={() => void handlePickImage()} style={styles.uploadBtn} accessibilityRole="button" accessibilityLabel="Upload Photo">
            <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
            <AppText style={styles.uploadBtnText}>Upload Photo</AppText>
          </Pressable>
        </View>
      </View>

      {/* ACTIONS */}
      <View style={styles.actions}>
        <Pressable onPress={handleSubmit} disabled={!canSubmit} style={[styles.submitBtn, !canSubmit ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !canSubmit }} accessibilityLabel="Save and Track Electronics">
          <AppText style={styles.submitText}>Save &amp; Track Electronics</AppText>
        </Pressable>
        <Pressable onPress={onMinimize} style={styles.minimizeBtn} accessibilityRole="button" accessibilityLabel="Minimize, auto-returns in 10 seconds">
          <AppText style={styles.minimizeText}>Minimize (Auto-returns in 10s)</AppText>
        </Pressable>
      </View>

      {/* EXISTING DROPDOWN UI / STYLE for Area */}
      <DropdownModal visible={areaPickerOpen} title="Area" onClose={() => setAreaPickerOpen(false)}>
        {AREA_OPTIONS.map((a) => (
          <RadioOptionRow key={a} label={a} selected={area === a} onPress={() => { setArea(a); setAreaPickerOpen(false); }} />
        ))}
      </DropdownModal>
    </ScrollView>
  );
}

function round(n: number): number { return Math.round(n * 100) / 100; }

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.72)", justifyContent: "center", padding: 12 },
  container: { backgroundColor: CARD, borderWidth: 2, borderColor: GREEN, borderRadius: 16, overflow: "hidden", maxHeight: "92%", width: "100%" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: GREEN, paddingHorizontal: 16, paddingVertical: 12 },
  headerText: { flex: 1, minWidth: 0 },
  headerBadges: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  mandatoryBadge: { backgroundColor: GOLD, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  mandatoryBadgeText: { color: TEXT, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  queueLabel: { color: "rgba(255,255,255,0.9)", fontSize: 12 },
  title: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", marginTop: 4 },
  deltaBadge: { backgroundColor: RED, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  deltaBadgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  scroll: { flexShrink: 1 },
  form: { padding: 16, gap: 12 },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: DIVIDER, borderWidth: 1, borderColor: BORDER, borderRadius: 12, padding: 10 },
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
  catalogArea: { color: "#525D55", fontSize: 12 },
  fieldLabel: { color: TEXT, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  required: { color: RED },
  input: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: GREEN, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, color: TEXT },
  inputBold: { fontWeight: "800" },
  gridRow: { flexDirection: "row", gap: 10 },
  gridCol: { flex: 1, minWidth: 0 },
  dropdownTrigger: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: GREEN, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
  dropdownText: { fontSize: 12, color: TEXT, flexShrink: 1 },
  dropdownPlaceholder: { color: "#6B7280" },
  areaInput: { marginTop: 6 },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 4 },
  imageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  imagePreview: { width: 56, height: 56, borderRadius: 12, borderWidth: 2, borderStyle: "solid", borderColor: GREEN, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#FFFFFF", flexShrink: 0 },
  imagePreviewImg: { width: "100%", height: "100%" },
  uploadBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: GREEN, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  uploadBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  actions: { gap: 8, paddingTop: 4 },
  submitBtn: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  minimizeBtn: { backgroundColor: "#FEF3C7", borderWidth: 1, borderColor: "#D97706", borderRadius: 12, paddingVertical: 8, alignItems: "center" },
  minimizeText: { color: "#92400E", fontSize: 12, fontWeight: "600" },
});

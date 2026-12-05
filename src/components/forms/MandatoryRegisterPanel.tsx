import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import AppText from "@/components/ui/AppText";
import { DropdownModal, RadioOptionRow } from "@/components/ui/DropdownModal";
import { CATALOG_IMAGES, GIVEN_CATALOG, type CatalogItem } from "@/constants/electronicsCatalog";
import { useAppColors } from "@/hooks/useAppColors";

// ============================================================
// MANDATORY REGISTER ELECTRONICS PANEL
//
// SAME panel + SAME onSubmit -> `electronics` registration for
// BOTH actual detected plug-ins AND temporary demo simulation.
//
//   DETECTED: full form + Upload Electronics Image; user types.
//   CATALOG : `GIVEN_CATALOG`, `type='given'`,`catalog_key`,
//             `watts`,`area` READ-ONLY; NO custom area; NO form;
//             NO image upload; vertical scroll; keep UI card.
//             Advisable first; not-advisable = red + not selectable.
//
// `+N W` = live `monitoring.current_load`, exact, NOT previous.
// No inline warnings; strict. Minimize auto-returns in 10s.
// "Electronics", not "Electronics". No Quick icon. No skip.
// ============================================================

export type PlugInDetection = {
  id: string;
  deltaWatts: number;
  prevTotal: number;
  newTotal: number;
  suggestedName?: string;
  /** Live `monitoring.current_load` (`INA228 Load Side battery load`), exact, NOT previous. */
  currentLoadW?: number;
};

export type AdviceLevel = { label: string; bg: string; text: string };
export type MandatoryRegisterSource = "detected" | "catalog";

export type MandatoryRegisterPayload = {
  name: string;
  /** Exact watts; no min/max; 1..720 + capacity-checked. */
  watts: number;
  /** Mandatory area; for catalog = `uiArea`; DB `area`. */
  area: string;
  imageUri?: string | null;
  imageMimeType?: string | null;
  /** Null => default `adlawatt-icon`, uploaded to `image_url`. */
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

const NAME_MAX = 40;
const NAME_MAX_WORDS = 3;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '&.\-/]*$/u;
const MAX_WATTS = 720;
const MINIMIZE_REOPEN_MS = 10_000;

const GREEN = "#0B7A4B";
const GOLD = "#E5B80B";
const CARD = "#FAF8F0";
const BORDER = "#D5CCA8";
const MUTED = "#525D55";
const RED = "#DC2626";
const RED_BG = "#FEE2E2";
const DIVIDER = "#EFE9D2";

function sanitizeName(raw: string): string {
  let out = "";
  for (const ch of raw) if (/[\p{L}\p{N} '&.\-/]/u.test(ch)) out += ch;
  return out.replace(/\s+/g, " ").slice(0, NAME_MAX);
}

function nameValid(name: string): boolean {
  const t = name.trim();
  if (t.length < 1 || t.length > NAME_MAX) return false;
  if (t.split(/\s+/).filter(Boolean).length > NAME_MAX_WORDS) return false;
  return NAME_PATTERN.test(t);
}

function sanitizeWatts(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, "");
}

function clampWattsStr(raw: string, max: number): string {
  const s = sanitizeWatts(raw);
  if (s === "" || s === ".") return s;
  const n = Number(s);
  return Number.isFinite(n) && n > max ? String(max) : s;
}

function round(n: number): number { return Math.round(n * 100) / 100; }

// `+N W` = live `monitoring.current_load`, exact, NOT previous value.
function detectedWattsPill(d: PlugInDetection, currentLoadW: number | null | undefined): number {
  const v = typeof currentLoadW === "number" && Number.isFinite(currentLoadW) ? currentLoadW : d.currentLoadW;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return d.newTotal;
}

// Catalog areas from `GIVEN_CATALOG` (NO `CUSTOM_AREA`).
const AREA_OPTIONS: string[] = Array.from(new Set(GIVEN_CATALOG.map((c) => c.uiArea)));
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
  const colors = useAppColors();
  const styles = getStyles(colors);
const [minimized, setMinimized] = useState(false);
  const reopenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearReopen = useCallback(() => {
    if (reopenTimerRef.current) { clearTimeout(reopenTimerRef.current); reopenTimerRef.current = null; }
  }, []);

  useEffect(() => () => clearReopen(), [clearReopen]);

  const handleMinimize = useCallback(() => {
    clearReopen();
    setMinimized(true);
    onMinimize();                         // notify parent (pending banner etc.)
    reopenTimerRef.current = setTimeout(() => setMinimized(false), MINIMIZE_REOPEN_MS); // auto-return in 10s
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
  
  const colors = useAppColors();
  const styles = getStyles(colors);
// DETECTED mode fields.
  const [name, setName] = useState(""); // empty when detected plugged electronics; user types
  const [wattsStr, setWattsStr] = useState(clampWattsStr(String(detection.deltaWatts), MAX_WATTS));
  const [area, setArea] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);

  // CATALOG mode.
  const [source, setSource] = useState<MandatoryRegisterSource>("detected");
  const [catalogKey, setCatalogKey] = useState<string | null>(null);
  const isCatalog = source === "catalog";

  const watts = useMemo(() => { const n = Number(wattsStr); return Number.isFinite(n) ? n : 0; }, [wattsStr]);

  const violation = watts > 0 ? capacityViolationFor(watts) : null;
  const advice = watts > 0 ? adviceFor(watts) : null;

  // DETECTED requires strict name + watts + area; CATALOG selection requires not-advisable=blocked.
  const canSubmitDetected = nameValid(name) && watts > 0 && watts <= MAX_WATTS && area.trim().length > 0 && !violation;

  // ---- CATALOG advisability ----
  const catalog = useMemo(() => {
    const scored = GIVEN_CATALOG.map((item) => {
      const itemViolation = capacityViolationFor(item.watts);
      const itemAdvice = adviceFor(item.watts);
      const notAdvisable = !!itemViolation || itemAdvice.label === "Blocked";
      return { item, notAdvisable };
    });
    // advisable first; not-advisable after (red + not selectable)
    scored.sort((a, b) => Number(a.notAdvisable) - Number(b.notAdvisable));
    return scored;
  }, [capacityViolationFor, adviceFor]);

  const selectedCatalogImage = catalogKey ? CATALOG_IMAGES[catalogKey] ?? null : null;
  const previewSource = imageUri ? { uri: imageUri } : selectedCatalogImage ?? DEFAULT_IMAGE;

  // reset everything back to DETECTED baseline (when exiting catalog)
  const resetDetected = useCallback(() => {
    setName("");
    setWattsStr(clampWattsStr(String(detection.deltaWatts), MAX_WATTS));
    setArea("");
    setImageUri(null);
    setImageMimeType(null);
    setCatalogKey(null);
  }, [detection.deltaWatts]);

  const selectDetected = useCallback(() => { setSource("detected"); resetDetected(); }, [resetDetected]);
  const selectCatalog = useCallback(() => { setSource("catalog"); }, []);

  const applyCatalog = useCallback((item: CatalogItem) => {
    // only advisable items reach here (not-advisable not selectable)
    setSource("catalog");
    setCatalogKey(item.key);
    // CATALOG read-only fields; no custom area; no editing watts/area
  }, []);

  // CATALOG `Save & Track Electronics` -> type='given' -> `electronics`.
  const handleSubmitCatalog = useCallback(() => {
    const item = GIVEN_CATALOG.find((c) => c.key === catalogKey);
    if (!item) return;
    const v = capacityViolationFor(item.watts);
    if (v || adviceFor(item.watts).label === "Blocked") return; // only advisable catalog electronics
    onSubmit({
      name: item.name,
      watts: item.watts,
      area: item.uiArea,
      imageUri: null,
      imageMimeType: null,
      useDefaultImage: true,
      detection,
      source: "catalog",
      catalogKey: item.key,
      appId: null,
    });
  }, [catalogKey, capacityViolationFor, adviceFor, onSubmit, detection]);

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
    } catch { /* default `adlawatt-icon` used */ }
  }, []);

  // Take a NEW photo with the device camera. Own button beside
  // Upload Photo. requestCameraPermissionsAsync (app.json
  // cameraPermission + android CAMERA). Feeds the SAME
  // imageUri/imageMimeType -> handleSubmitDetected ->
  // registerElectronics payload.imageUri -> uploadElectronicsPhoto
  // -> image_url. (not gallery-only)
  const handleTakePhoto = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;
      setImageUri(asset.uri);
      setImageMimeType(asset.mimeType ?? null);
    } catch { /* default adlawatt-icon used */ }
  }, []);

  const handleSubmitDetected = useCallback(() => {
    if (!canSubmitDetected) return;
    onSubmit({
      name: name.trim(),
      watts,
      area: area.trim(),
      imageUri,
      imageMimeType,
      useDefaultImage: !imageUri,
      detection,
      source: "detected",
      catalogKey: null,
      appId: null,
    });
  }, [canSubmitDetected, name, watts, area, imageUri, imageMimeType, detection, onSubmit]);

  /* ================= CATALOG MODE (no form, no image upload, vertical scroll, keep card) ================= */
  if (isCatalog) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        {/* ACTIVE LOAD INFO + SAFE/UNSAFE (same as Detected) */}
        <View style={styles.infoRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={styles.infoLabel}>Active Load Above 8W Inverter Baseline</AppText>
            <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
          </View>
          {advice ? <View style={[styles.advicePill, { backgroundColor: advice.bg }]}><AppText style={[styles.advicePillText, { color: advice.text }]} numberOfLines={1}>{advice.label}</AppText></View> : null}
        </View>

        {/* switch back to DETECTED -> fields reset */}
        <View style={styles.sourceTabs}>
          <Pressable onPress={selectDetected} style={[styles.sourceTab, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityLabel="Back to detected electronics">
            <AppText style={styles.sourceTabText}>Detected</AppText>
          </Pressable>
          <Pressable onPress={selectCatalog} style={[styles.sourceTab, styles.sourceTabActive]} accessibilityRole="button" accessibilityState={{ selected: true }} accessibilityLabel="Catalog electronics">
            <AppText style={styles.sourceTabTextActive}>Catalog</AppText>
          </Pressable>
        </View>

        {/* VERTICAL scroll list, keep UI card */}
        <ScrollView style={styles.catalogScrollV} contentContainerStyle={styles.catalogListV} showsVerticalScrollIndicator nestedScrollEnabled>
          {catalog.map(({ item, notAdvisable }) => {
            const active = catalogKey === item.key;
            const image = CATALOG_IMAGES[item.key];
            const disabled = notAdvisable;
            return (
              <Pressable
                key={item.key}
                onPress={disabled ? undefined : () => applyCatalog(item)}
                disabled={disabled}
                style={[styles.catalogCard, active ? styles.catalogItemActive : null, disabled ? styles.catalogDisabled : null]}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled }}
                accessibilityLabel={`${item.name}, ${item.watts} watts, ${item.uiArea}${notAdvisable ? ", not advisable" : ""}`}
              >
                <View style={styles.catalogImageWrap}>{image ? <Image source={image} style={styles.catalogImage} resizeMode="contain" /> : null}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText style={styles.catalogName} numberOfLines={2}>{item.name}</AppText>
                  <AppText style={styles.catalogWatts}>{`${item.watts} W`}</AppText>
                  <AppText style={styles.catalogArea} numberOfLines={1}>{item.uiArea}</AppText>
                  {notAdvisable ? <AppText style={styles.notAdvisableTag}>Not advisable</AppText> : <AppText style={styles.advisableTag}>Advisable</AppText>}
                </View>
                <Ionicons name={disabled ? "close-circle" : "add-circle-outline"} size={20} color={disabled ? RED : GREEN} />
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Save & Track Electronics + Minimize (same as Detected) */}
        <View style={styles.actions}>
          <Pressable onPress={handleSubmitCatalog} disabled={!catalogKey} style={[styles.submitBtn, !catalogKey ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !catalogKey }} accessibilityLabel="Save and Track Electronics">
            <AppText style={styles.submitText}>Save &amp; Track Electronics</AppText>
          </Pressable>
          <Pressable onPress={onMinimize} style={styles.minimizeBtn} accessibilityRole="button" accessibilityLabel="Minimize, auto-returns in 10 seconds">
            <AppText style={styles.minimizeText}>Minimize (Auto-returns in 10s)</AppText>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  /* ================= DETECTED MODE (full form + upload image) ================= */
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.infoRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={styles.infoLabel}>Active Load Above 8W Inverter Baseline</AppText>
          <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
        </View>
        {advice ? <View style={[styles.advicePill, { backgroundColor: advice.bg }]}><AppText style={[styles.advicePillText, { color: advice.text }]} numberOfLines={1}>{advice.label}</AppText></View> : null}
      </View>

      {/* DETECTED / CATALOG switch */}
      <View style={styles.sourceTabs}>
        <Pressable onPress={selectDetected} style={[styles.sourceTab, styles.sourceTabActive, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityState={{ selected: true }} accessibilityLabel="Detected electronics">
          <AppText style={styles.sourceTabTextActive}>Detected</AppText>
        </Pressable>
        <Pressable onPress={selectCatalog} style={styles.sourceTab} accessibilityRole="button" accessibilityLabel="Catalog electronics">
          <AppText style={styles.sourceTabText}>Catalog</AppText>
        </Pressable>
      </View>

      {/* ELECTRONICS NAME (strict; empty when detected; user types) */}
      <View>
        <AppText style={styles.fieldLabel}>Electronics Name <AppText style={styles.required}>*</AppText></AppText>
        <TextInput style={styles.input} value={name} onChangeText={(t) => setName(sanitizeName(t))} maxLength={NAME_MAX} placeholder="e.g., Stand Fan, Laptop, TV" placeholderTextColor="#6B7280" accessibilityLabel="Electronics Name" autoCapitalize="words" />
      </View>

      {/* EXACT WATTS + AREA (left / right) */}
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Exact Watts (W) <AppText style={styles.required}>*</AppText></AppText>
          <TextInput style={[styles.input, styles.inputBold]} value={wattsStr} onChangeText={(t) => setWattsStr(clampWattsStr(t, MAX_WATTS))} keyboardType="numeric" maxLength={6} placeholder="W" placeholderTextColor="#6B7280" accessibilityLabel="Exact Watts" />
        </View>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Area <AppText style={styles.required}>*</AppText></AppText>
          <Pressable onPress={() => setAreaPickerOpen(true)} style={styles.dropdownTrigger} accessibilityRole="button" accessibilityLabel={`Area ${area || "none"}. Open dropdown`}>
            <AppText style={[styles.dropdownText, area.trim() ? null : styles.dropdownPlaceholder]} numberOfLines={1}>{area.trim() || "Select area"}</AppText>
            <Ionicons name="chevron-down" size={18} color="#6B7280" />
          </Pressable>
          <TextInput style={[styles.input, styles.areaInput]} value={area} onChangeText={setArea} placeholder="Or type a specific area" placeholderTextColor="#6B7280" accessibilityLabel="Area" maxLength={NAME_MAX} />
        </View>
      </View>

      {/* DIVIDER */}
      <View style={styles.divider} />

      {/* ELECTRONICS IMAGE (DETECTED only) */}
      <View>
        <AppText style={styles.fieldLabel}>Electronics Image</AppText>
        <View style={styles.imageRow}>
          <View style={styles.imagePreview}><Image source={previewSource} style={styles.imagePreviewImg} resizeMode="contain" /></View>
          <Pressable onPress={() => void handlePickImage()} style={styles.uploadBtn} accessibilityRole="button" accessibilityLabel="Upload Photo">
            <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
            <AppText style={styles.uploadBtnText}>Upload Photo</AppText>
          </Pressable>
          <Pressable onPress={() => void handleTakePhoto()} style={styles.cameraBtn} accessibilityRole="button" accessibilityLabel="Take Photo">
            <Ionicons name="camera" size={14} color="#FFFFFF" />
            <AppText style={styles.cameraBtnText}>Take Photo</AppText>
          </Pressable>
        </View>
      </View>

      {/* ACTIONS */}
      <View style={styles.actions}>
        <Pressable onPress={handleSubmitDetected} disabled={!canSubmitDetected} style={[styles.submitBtn, !canSubmitDetected ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !canSubmitDetected }} accessibilityLabel="Save and Track Electronics">
          <AppText style={styles.submitText}>Save &amp; Track Electronics</AppText>
        </Pressable>
        <Pressable onPress={onMinimize} style={styles.minimizeBtn} accessibilityRole="button" accessibilityLabel="Minimize, auto-returns in 10 seconds">
          <AppText style={styles.minimizeText}>Minimize (Auto-returns in 10s)</AppText>
        </Pressable>
      </View>

      <DropdownModal visible={areaPickerOpen} title="Area" onClose={() => setAreaPickerOpen(false)}>
        {AREA_OPTIONS.map((a) => <RadioOptionRow key={a} label={a} selected={area === a} onPress={() => { setArea(a); setAreaPickerOpen(false); }} />)}
      </DropdownModal>
    </ScrollView>
  );
}

const getStyles = (colors: ReturnType<typeof useAppColors>) =>
  StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.72)", justifyContent: "center", padding: 12 },
  container: { backgroundColor: CARD, borderWidth: 2, borderColor: colors.primary, borderRadius: 16, overflow: "hidden", maxHeight: "92%", width: "100%" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 12 },
  headerText: { flex: 1, minWidth: 0 },
  headerBadges: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  mandatoryBadge: { backgroundColor: GOLD, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  mandatoryBadgeText: { color: colors.text, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  queueLabel: { color: "rgba(255,255,255,0.9)", fontSize: 12 },
  title: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", marginTop: 4 },
  deltaBadge: { backgroundColor: RED, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  deltaBadgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  scroll: { flexShrink: 1 },
  form: { padding: 16, gap: 12 },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: DIVIDER, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10 },
  infoLabel: { color: MUTED, fontSize: 12, fontWeight: "600" },
  infoValue: { color: colors.text, fontSize: 12, fontWeight: "800", marginTop: 2 },
  advicePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 0 },
  advicePillText: { fontSize: 12, fontWeight: "800" },
  sourceTabs: { flexDirection: "row", gap: 6 },
  sourceTab: { borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  sourceTabSpacing: { marginRight: 2 },
  sourceTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  sourceTabText: { fontSize: 12, fontWeight: "800", color: colors.text },
  sourceTabTextActive: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  fieldLabel: { color: colors.text, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  required: { color: RED },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, color: colors.text },
  inputBold: { fontWeight: "800" },
  gridRow: { flexDirection: "row", gap: 10 },
  gridCol: { flex: 1, minWidth: 0 },
  dropdownTrigger: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
  dropdownText: { fontSize: 12, color: colors.text, flexShrink: 1 },
  dropdownPlaceholder: { color: "#6B7280" },
  areaInput: { marginTop: 6 },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 4 },
  imageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  imagePreview: { width: 56, height: 56, borderRadius: 12, borderWidth: 2, borderStyle: "solid", borderColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: colors.surface, flexShrink: 0 },
  imagePreviewImg: { width: "100%", height: "100%" },
  uploadBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  uploadBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  cameraBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  cameraBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  actions: { gap: 8, paddingTop: 4 },
  submitBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  minimizeBtn: { backgroundColor: "#FEF3C7", borderWidth: 1, borderColor: "#D97706", borderRadius: 12, paddingVertical: 8, alignItems: "center" },
  minimizeText: { color: "#92400E", fontSize: 12, fontWeight: "600" },
  // CATALOG mode
  catalogScrollV: { maxHeight: 320 },
  catalogListV: { gap: 8, paddingBottom: 8 },
  catalogCard: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10, backgroundColor: colors.surface },
  catalogItemActive: { borderColor: colors.primary, backgroundColor: "#F0FDF4" },
  catalogDisabled: { opacity: 0.5, borderColor: RED, backgroundColor: RED_BG },
  catalogImageWrap: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  catalogImage: { width: 44, height: 44 },
  catalogName: { color: colors.text, fontSize: 12, fontWeight: "800", lineHeight: 14 },
  catalogWatts: { color: GREEN, fontSize: 12, fontWeight: "800", marginTop: 2 },
  catalogArea: { color: MUTED, fontSize: 12 },
  advisableTag: { color: GREEN, fontSize: 12, fontWeight: "800", marginTop: 2 },
  notAdvisableTag: { color: RED, fontSize: 12, fontWeight: "800", marginTop: 2 },
});

import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type ImageStyle } from "react-native";

import AppText from "@/components/ui/AppText";
import { recentImageSourceFor } from "@/components/forms/recentImageSource";
import { useAppColors } from "@/hooks/useAppColors";
import { DropdownModal, RadioOptionRow } from "@/components/ui/DropdownModal";
import { CATALOG_IMAGES, GIVEN_CATALOG, type CatalogItem } from "@/constants/electronicsCatalog";
import { prefetchElectronicsPhotos } from "@/services/electronicsPhotoService";
import { getRecentElectronics } from "@/services/recentElectronics";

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
export type MandatoryRegisterSource = "detected" | "recent" | "catalog";

// RECENT: a previously registered electronics row owned by the
// user, read back from `public.electronics`. `id` = app_id ??
// row id. `type` = 'given'|'custom'. No re-entry; matching +
// capacity still enforced.
export type RecentElectronic = {
  id: string;
  name: string;
  watts: number;
  area: string;
  imageUrl?: string | null;
  type?: string | null;
  catalogKey?: string | null;
  dateCreated?: string | null;
  createdAt?: string | null;
};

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
  /** RECENT: id of existing `electronics` row to re-select (no re-entry). */
  recentId?: string | null;
  /** RECENT: original `type` ('given'|'custom'). */
  recentType?: string | null;
  /** RECENT: existing image URL for rendered restoration; no upload. */
  recentImageUrl?: string | null;
};

export type CapacityViolationOptions = {
  /** Watts already present in `current_load`, not an additional proposed load. */
  alreadyAdded?: boolean;
};

export type CapacityViolationCheck = (
  watts: number,
  options?: CapacityViolationOptions,
) => string | null;

export type MandatoryRegisterPanelProps = {
  visible: boolean;
  detection: PlugInDetection | null;
  queueCount: number;
  capacityViolationFor: CapacityViolationCheck;
  adviceFor: (watts: number) => AdviceLevel;
  /** Live `monitoring.current_load`, exact value, NOT previous. */
  currentLoadW?: number | null;
  onSubmit: (payload: MandatoryRegisterPayload) => void | Promise<void>;
  onMinimize: () => void;
};

const NAME_MAX = 40;
const NAME_MAX_WORDS = 3;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '&.\-/]*$/u;
const MAX_WATTS = 720;
const MINIMIZE_REOPEN_MS = 10_000;

// RECENT matching: a selected recent may be added only if its
// exact watts match the currently detected watts, allowing a
// little higher or lower, AND its watts are still inside the
// current load detected. `tolerance = max(2W, 10%)`. Capacity
// + advisability are checked separately and still apply.
export const RECENT_MATCH_MIN_TOLERANCE_W = 2;
export const RECENT_MATCH_TOLERANCE_PCT = 0.1;

export function recentMatchTolerance(watts: number): number {
  const w = Number.isFinite(watts) ? Math.abs(watts) : 0;
  return Math.max(RECENT_MATCH_MIN_TOLERANCE_W, w * RECENT_MATCH_TOLERANCE_PCT);
}

export type RecentMatch = {
  match: boolean;
  tolerance: number;
  lower: number;
  upper: number;
  insideCurrentLoad: boolean;
  detectedWatts: number;
  currentLoadW: number;
};

export function matchRecentElectronic(
  recentWatts: number,
  detectedWatts: number,
  currentLoadW?: number | null,
): RecentMatch {
  const recentW = Number.isFinite(recentWatts) ? recentWatts : NaN;
  const detectedW = Number.isFinite(detectedWatts) ? detectedWatts : NaN;
  const totalW =
    typeof currentLoadW === "number" && Number.isFinite(currentLoadW)
      ? currentLoadW
      : detectedW;
  const tolerance = recentMatchTolerance(recentW);
  const lower = recentW - tolerance;
  const upper = recentW + tolerance;
  const insideCurrentLoad =
    Number.isFinite(recentW) && Number.isFinite(totalW)
      ? recentW <= totalW
      : false;
  const match =
    Number.isFinite(recentW) &&
    Number.isFinite(detectedW) &&
    detectedW >= lower &&
    detectedW <= upper &&
    insideCurrentLoad;
  return { match, tolerance, lower, upper, insideCurrentLoad, detectedWatts: detectedW, currentLoadW: totalW };
}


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

function RecentImage({ item, name, style }: { item: RecentElectronic; name: string; style: ImageStyle }) {
  const source = recentImageSourceFor(item, DEFAULT_IMAGE);
  const [failedSourceKey, setFailedSourceKey] = useState<string | null>(null);
  const sourceKey = typeof source === "number"
    ? `n:${source}`
    : JSON.stringify(source);
  const failed = failedSourceKey === sourceKey;

  return (
    <Image
      source={failed ? DEFAULT_IMAGE : source}
      defaultSource={DEFAULT_IMAGE}
      style={style}
      resizeMode="contain"
      onError={() => setFailedSourceKey(sourceKey)}
      accessibilityLabel={`${name} image`}
    />
  );
}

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
              <AppText style={styles.title}>Electronics Detected (&gt; 7W)</AppText>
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
            onSubmit={async (p) => { clearReopen(); setMinimized(false); await onSubmit(p); }}
            onMinimize={handleMinimize}
            currentLoadW={currentLoadW}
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
  currentLoadW,
}: {
  detection: PlugInDetection;
  capacityViolationFor: CapacityViolationCheck;
  adviceFor: (watts: number) => AdviceLevel;
  onSubmit: (payload: MandatoryRegisterPayload) => void | Promise<void>;
  onMinimize: () => void;
  currentLoadW?: number | null;
}) {
  
  const colors = useAppColors();
  const styles = getStyles(colors);
// DETECTED mode fields.
  const [name, setName] = useState(""); // empty when detected plugged electronics; user types
  const [wattsStr, setWattsStr] = useState(
    detection.deltaWatts > 0
      ? clampWattsStr(String(detection.deltaWatts), MAX_WATTS)
      : "",
  );
  const [area, setArea] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);

  // CATALOG mode.
  const [source, setSource] = useState<MandatoryRegisterSource>("detected");
  const [catalogKey, setCatalogKey] = useState<string | null>(null);
  const isCatalog = source === "catalog";
  const isRecent = source === "recent";

  // RECENT mode.
  const [recents, setRecents] = useState<RecentElectronic[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [recentKey, setRecentKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const watts = useMemo(() => { const n = Number(wattsStr); return Number.isFinite(n) ? n : 0; }, [wattsStr]);

  const violation =
    watts > 0
      ? capacityViolationFor(watts, { alreadyAdded: true })
      : null;

  // DETECTED requires strict name + watts + area; CATALOG selection requires not-advisable=blocked.
  const canSubmitDetected = nameValid(name) && watts > 0 && watts <= MAX_WATTS && area.trim().length > 0 && !violation;

  // RECENT matching: exact watts match detected added watts ± tolerance AND recent watts still inside current load detected; capacity + advisable still apply.
  const currentLoadTotalW = detectedWattsPill(detection, currentLoadW);
  const detectedAddedW = detection.deltaWatts;

  // ---- CATALOG advisability ----
  const catalog = useMemo(() => {
    const scored = GIVEN_CATALOG.map((item) => {
      const itemViolation = capacityViolationFor(item.watts, {
        alreadyAdded: false,
      });
      const itemAdvice = adviceFor(item.watts);
      const notAdvisable = !!itemViolation || itemAdvice.label === "Blocked";
      return { item, notAdvisable };
    });
    // advisable first; not-advisable after (red + not selectable)
    scored.sort((a, b) => Number(a.notAdvisable) - Number(b.notAdvisable));
    return scored;
  }, [capacityViolationFor, adviceFor]);

  const selectedRecent = useMemo(
    () => recents.find((r) => r.id === recentKey) ?? null,
    [recents, recentKey],
  );

  const recentMatch = useMemo(() => {
    if (!selectedRecent) return null;
    return matchRecentElectronic(selectedRecent.watts, detectedAddedW, currentLoadTotalW);
  }, [selectedRecent, detectedAddedW, currentLoadTotalW]);

  const recentViolation = selectedRecent
    ? capacityViolationFor(selectedRecent.watts, {
        alreadyAdded: true,
      })
    : null;
  const recentNotAdvisable = selectedRecent
    ? adviceFor(selectedRecent.watts).label === "Blocked" || !!recentViolation
    : false;

  const canSubmitRecent =
    !!selectedRecent &&
    !!recentMatch?.match &&
    !recentNotAdvisable &&
    selectedRecent.area.trim().length > 0;

  const selectedCatalogImage = catalogKey ? CATALOG_IMAGES[catalogKey] ?? null : null;
  const previewSource = imageUri ? { uri: imageUri } : selectedCatalogImage ?? DEFAULT_IMAGE;

  // reset everything back to DETECTED baseline (when exiting catalog)
  const resetDetected = useCallback(() => {
    setName("");
    setWattsStr(
      detection.deltaWatts > 0
        ? clampWattsStr(String(detection.deltaWatts), MAX_WATTS)
        : "",
    );
    setArea("");
    setImageUri(null);
    setImageMimeType(null);
    setCatalogKey(null);
  }, [detection.deltaWatts]);

  const selectDetected = useCallback(() => { setSource("detected"); resetDetected(); }, [resetDetected]);
  const selectCatalog = useCallback(() => { setSource("catalog"); }, []);

  const loadRecents = useCallback(async () => {
    setRecentLoading(true);
    setRecentError(null);
    try {
      const rows = await getRecentElectronics();
      setRecents(rows);
      prefetchElectronicsPhotos(rows.map((item) => item.type === "given" ? null : item.imageUrl));
    } catch (e) {
      setRecentError(e instanceof Error ? e.message : "Could not load recent electronics");
      setRecents([]);
    } finally {
      setRecentLoading(false);
    }
  }, []);

  const selectRecent = useCallback(() => {
    setSource("recent");
    void loadRecents();
  }, [loadRecents]);

  const applyRecent = useCallback((item: RecentElectronic) => {
    setRecentKey(item.id);
  }, []);

  const applyCatalog = useCallback((item: CatalogItem) => {
    // only advisable items reach here (not-advisable not selectable)
    setSource("catalog");
    setCatalogKey(item.key);
    // CATALOG read-only fields; no custom area; no editing watts/area
  }, []);

  const runSubmit = useCallback(async (payload: MandatoryRegisterPayload) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(payload);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not register electronics.");
    } finally {
      setSubmitting(false);
    }
  }, [onSubmit, submitting]);

  // RECENT `Save & Track Electronics` -> re-select existing row (no re-entry, no duplicate). Blocked unless matching + advisable.
  const handleSubmitRecent = useCallback(() => {
    if (!canSubmitRecent || !selectedRecent || submitting) return;
    const isGiven = (selectedRecent.type ?? "custom") === "given";
    void runSubmit({
      name: selectedRecent.name,
      watts: selectedRecent.watts,
      area: selectedRecent.area.trim(),
      imageUri: null,
      imageMimeType: null,
      useDefaultImage: !selectedRecent.imageUrl,
      detection,
      source: "recent",
      catalogKey: isGiven ? selectedRecent.catalogKey ?? null : null,
      appId: selectedRecent.id,
      recentId: selectedRecent.id,
      recentType: isGiven ? "given" : "custom",
      recentImageUrl: selectedRecent.imageUrl ?? null,
    });
  }, [canSubmitRecent, selectedRecent, runSubmit, detection, submitting]);

  // CATALOG `Save & Track Electronics` -> type='given' -> `electronics`.
  const handleSubmitCatalog = useCallback(() => {
    const item = GIVEN_CATALOG.find((c) => c.key === catalogKey);
    if (!item || submitting) return;
    const v = capacityViolationFor(item.watts, {
      alreadyAdded: false,
    });
    if (v || adviceFor(item.watts).label === "Blocked") return; // only advisable catalog electronics
    void runSubmit({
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
  }, [catalogKey, capacityViolationFor, adviceFor, runSubmit, detection, submitting]);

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
    if (!canSubmitDetected || submitting) return;
    void runSubmit({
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
  }, [canSubmitDetected, name, watts, area, imageUri, imageMimeType, detection, runSubmit, submitting]);

  /* ================= RECENT MODE (previously registered; matching-gated; no re-entry) ================= */
  if (isRecent) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        <View style={styles.infoRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={styles.infoLabel}>Active Load Above 7W Inverter Baseline</AppText>
            <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
          </View>
        </View>

        <View style={styles.sourceTabs}>
          <Pressable onPress={selectDetected} style={[styles.sourceTab, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityLabel="Back to detected electronics">
            <AppText style={styles.sourceTabText}>Detected</AppText>
          </Pressable>
          <Pressable onPress={selectRecent} style={[styles.sourceTab, styles.sourceTabActive, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityState={{ selected: true }} accessibilityLabel="Recent electronics">
            <AppText style={styles.sourceTabTextActive}>Recent ({recents.length})</AppText>
          </Pressable>
          <Pressable onPress={selectCatalog} style={styles.sourceTab} accessibilityRole="button" accessibilityLabel="Catalog electronics">
            <AppText style={styles.sourceTabText}>Catalog</AppText>
          </Pressable>
        </View>

        <AppText style={styles.fieldLabel}>Recently registered — tap to re-add (no re-entry)</AppText>

        {recentLoading ? (
          <AppText style={styles.catalogArea}>Loading recent electronics…</AppText>
        ) : recentError ? (
          <AppText style={[styles.notAdvisableTag]}>{recentError}</AppText>
        ) : recents.length === 0 ? (
          <AppText style={styles.catalogArea}>No recent electronics yet. Register one in Detected, then it appears here.</AppText>
        ) : (
          <ScrollView style={styles.catalogScrollV} contentContainerStyle={styles.catalogListV} showsVerticalScrollIndicator nestedScrollEnabled>
            {recents.map((item) => {
              const active = recentKey === item.id;
              const m = matchRecentElectronic(item.watts, detectedAddedW, currentLoadTotalW);
              const v = capacityViolationFor(item.watts, {
                alreadyAdded: true,
              });
              const notAdvisable = adviceFor(item.watts).label === "Blocked" || !!v;
              const disabled = !m.match || notAdvisable || item.area.trim().length === 0;
              return (
                <Pressable
                  key={item.id}
                  onPress={disabled ? undefined : () => applyRecent(item)}
                  disabled={disabled}
                  style={[styles.catalogCard, active ? styles.catalogItemActive : null, disabled ? styles.catalogDisabled : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled }}
                  accessibilityLabel={`${item.name}, ${item.watts} watts, ${item.area}, ${m.match ? "matches detected" : "not matching detected"}${notAdvisable ? ", not advisable" : ""}`}
                >
                  <View style={styles.catalogImageWrap}>
                    <RecentImage item={item} name={item.name} style={styles.catalogImage} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText style={styles.catalogName} numberOfLines={2}>{item.name}</AppText>
                    <AppText style={styles.catalogWatts}>{`${item.watts} W`}</AppText>
                    <AppText style={styles.catalogArea} numberOfLines={1}>{item.area || "No area"}{item.type ? ` · ${item.type}` : ""}</AppText>
                    {m.match ? (
                      <AppText style={styles.advisableTag}>✓ Matches detected +{round(detectedAddedW)} W (±{round(m.tolerance)} W)</AppText>
                    ) : (
                      <AppText style={styles.notAdvisableTag}>
                        ✗ Not matching — detected +{round(detectedAddedW)} W vs recent {item.watts} W (needs {round(m.lower)}–{round(m.upper)} W{m.insideCurrentLoad ? "" : "; not inside current load"})
                      </AppText>
                    )}
                    {notAdvisable ? <AppText style={styles.notAdvisableTag}>Not advisable</AppText> : null}
                  </View>
                  <Ionicons name={disabled ? "close-circle" : "add-circle-outline"} size={20} color={disabled ? colors.error : colors.primary} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {submitError ? <AppText style={styles.notAdvisableTag} accessibilityRole="alert">{submitError}</AppText> : null}

        <View style={styles.actions}>
          <Pressable onPress={handleSubmitRecent} disabled={!canSubmitRecent || submitting} style={[styles.submitBtn, !canSubmitRecent || submitting ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !canSubmitRecent || submitting }} accessibilityLabel="Save and Track Electronics">
            <AppText style={styles.submitText}>Save &amp; Track Electronics</AppText>
          </Pressable>
          <Pressable onPress={onMinimize} style={styles.minimizeBtn} accessibilityRole="button" accessibilityLabel="Minimize, auto-returns in 10 seconds">
            <AppText style={styles.minimizeText}>Minimize (Auto-returns in 10s)</AppText>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  /* ================= CATALOG MODE (no form, no image upload, vertical scroll, keep card) ================= */
  if (isCatalog) {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        {/* ACTIVE LOAD INFO + SAFE/UNSAFE (same as Detected) */}
        <View style={styles.infoRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={styles.infoLabel}>Active Load Above 7W Inverter Baseline</AppText>
            <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
          </View>
          
        </View>

        {/* switch tabs; fields reset when leaving Detected */}
        <View style={styles.sourceTabs}>
          <Pressable onPress={selectDetected} style={[styles.sourceTab, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityLabel="Back to detected electronics">
            <AppText style={styles.sourceTabText}>Detected</AppText>
          </Pressable>
          <Pressable onPress={selectRecent} style={[styles.sourceTab, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityLabel="Recent electronics">
            <AppText style={styles.sourceTabText}>Recent ({recents.length})</AppText>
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
                <Ionicons name={disabled ? "close-circle" : "add-circle-outline"} size={20} color={disabled ? colors.error : colors.primary} />
              </Pressable>
            );
          })}
        </ScrollView>

        {submitError ? <AppText style={styles.notAdvisableTag} accessibilityRole="alert">{submitError}</AppText> : null}

        {/* Save & Track Electronics + Minimize (same as Detected) */}
        <View style={styles.actions}>
          <Pressable onPress={handleSubmitCatalog} disabled={!catalogKey || submitting} style={[styles.submitBtn, !catalogKey || submitting ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !catalogKey || submitting }} accessibilityLabel="Save and Track Electronics">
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
          <AppText style={styles.infoLabel}>Active Load Above 7W Inverter Baseline</AppText>
          <AppText style={styles.infoValue}>{`${detection.prevTotal} W → ${detection.newTotal} W (+${detection.deltaWatts} W)`}</AppText>
        </View>
        
      </View>

      {/* DETECTED / RECENT / CATALOG switch */}
      <View style={styles.sourceTabs}>
        <Pressable onPress={selectDetected} style={[styles.sourceTab, styles.sourceTabActive, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityState={{ selected: true }} accessibilityLabel="Detected electronics">
          <AppText style={styles.sourceTabTextActive}>Detected</AppText>
        </Pressable>
        <Pressable onPress={selectRecent} style={[styles.sourceTab, styles.sourceTabSpacing]} accessibilityRole="button" accessibilityLabel="Recent electronics">
          <AppText style={styles.sourceTabText}>Recent ({recents.length})</AppText>
        </Pressable>
        <Pressable onPress={selectCatalog} style={styles.sourceTab} accessibilityRole="button" accessibilityLabel="Catalog electronics">
          <AppText style={styles.sourceTabText}>Catalog</AppText>
        </Pressable>
      </View>

      {/* ELECTRONICS NAME (strict; empty when detected; user types) */}
      <View>
        <AppText style={styles.fieldLabel}>Electronics Name <AppText style={styles.required}>*</AppText></AppText>
        <TextInput style={styles.input} value={name} onChangeText={(t) => setName(sanitizeName(t))} maxLength={NAME_MAX} placeholder="e.g., Stand Fan, Laptop, TV" placeholderTextColor={colors.textSecondary} accessibilityLabel="Electronics Name" autoCapitalize="words" />
      </View>

      {/* EXACT WATTS + AREA (left / right) */}
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Exact Watts (W) <AppText style={styles.required}>*</AppText></AppText>
          <TextInput style={[styles.input, styles.inputBold]} value={wattsStr} onChangeText={(t) => setWattsStr(clampWattsStr(t, MAX_WATTS))} keyboardType="numeric" maxLength={6} placeholder="W" placeholderTextColor={colors.textSecondary} accessibilityLabel="Exact Watts" />
        </View>
        <View style={styles.gridCol}>
          <AppText style={styles.fieldLabel}>Area <AppText style={styles.required}>*</AppText></AppText>
          <Pressable onPress={() => setAreaPickerOpen(true)} style={styles.dropdownTrigger} accessibilityRole="button" accessibilityLabel={`Area ${area || "none"}. Open dropdown`}>
            <AppText style={[styles.dropdownText, area.trim() ? null : styles.dropdownPlaceholder]} numberOfLines={1}>{area.trim() || "Select area"}</AppText>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          <TextInput style={[styles.input, styles.areaInput]} value={area} onChangeText={setArea} placeholder="Or type a specific area" placeholderTextColor={colors.textSecondary} accessibilityLabel="Area" maxLength={NAME_MAX} />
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
            <Ionicons name="camera-outline" size={14} color={colors.onPrimary} />
            <AppText style={styles.uploadBtnText}>Upload Photo</AppText>
          </Pressable>
          <Pressable onPress={() => void handleTakePhoto()} style={styles.cameraBtn} accessibilityRole="button" accessibilityLabel="Take Photo">
            <Ionicons name="camera" size={14} color={colors.onPrimary} />
            <AppText style={styles.cameraBtnText}>Take Photo</AppText>
          </Pressable>
        </View>
      </View>

      {submitError ? <AppText style={styles.notAdvisableTag} accessibilityRole="alert">{submitError}</AppText> : null}

      {/* ACTIONS */}
      <View style={styles.actions}>
        <Pressable onPress={handleSubmitDetected} disabled={!canSubmitDetected || submitting} style={[styles.submitBtn, !canSubmitDetected || submitting ? styles.submitDisabled : null]} accessibilityRole="button" accessibilityState={{ disabled: !canSubmitDetected || submitting }} accessibilityLabel="Save and Track Electronics">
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
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 12 },
  container: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary, borderRadius: 16, overflow: "hidden", maxHeight: "92%", width: "100%" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: colors.headerBackground, paddingHorizontal: 16, paddingVertical: 12 },
  headerText: { flex: 1, minWidth: 0 },
  headerBadges: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  mandatoryBadge: { backgroundColor: colors.secondary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  mandatoryBadgeText: { color: colors.text, fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  queueLabel: { color: colors.headerContent, fontSize: 12, opacity: 0.9 },
  title: { color: colors.headerContent, fontSize: 14, fontWeight: "800", marginTop: 4 },
  deltaBadge: { backgroundColor: colors.error, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  deltaBadgeText: { color: colors.onPrimary, fontSize: 12, fontWeight: "800" },
  scroll: { flexShrink: 1 },
  form: { padding: 16, gap: 12 },
  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10 },
  infoLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  infoValue: { color: colors.text, fontSize: 12, fontWeight: "800", marginTop: 2 },
  sourceTabs: { flexDirection: "row", gap: 6 },
  sourceTab: { borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  sourceTabSpacing: { marginRight: 2 },
  sourceTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  sourceTabText: { fontSize: 12, fontWeight: "800", color: colors.text },
  sourceTabTextActive: { fontSize: 12, fontWeight: "800", color: colors.onPrimary },
  fieldLabel: { color: colors.text, fontSize: 12, fontWeight: "800", marginBottom: 4 },
  required: { color: colors.error },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, color: colors.text },
  inputBold: { fontWeight: "800" },
  gridRow: { flexDirection: "row", gap: 10 },
  gridCol: { flex: 1, minWidth: 0 },
  dropdownTrigger: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
  dropdownText: { fontSize: 12, color: colors.text, flexShrink: 1 },
  dropdownPlaceholder: { color: colors.textSecondary },
  areaInput: { marginTop: 6 },
  divider: { height: 1, backgroundColor: colors.cardBorder, marginVertical: 4 },
  imageRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  imagePreview: { width: 56, height: 56, borderRadius: 12, borderWidth: 2, borderStyle: "solid", borderColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: colors.surface, flexShrink: 0 },
  imagePreviewImg: { width: "100%", height: "100%" },
  uploadBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  uploadBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: "600" },
  cameraBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  cameraBtnText: { color: colors.onPrimary, fontSize: 12, fontWeight: "600" },
  actions: { gap: 8, paddingTop: 4 },
  submitBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: colors.onPrimary, fontSize: 12, fontWeight: "800" },
  minimizeBtn: { backgroundColor: colors.warning + "22", borderWidth: 1, borderColor: colors.warning, borderRadius: 12, paddingVertical: 8, alignItems: "center" },
  minimizeText: { color: colors.warning, fontSize: 12, fontWeight: "600" },
  // CATALOG mode
  catalogScrollV: { maxHeight: 320 },
  catalogListV: { gap: 8, paddingBottom: 8 },
  catalogCard: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10, backgroundColor: colors.surface },
  catalogItemActive: { borderColor: colors.primary, backgroundColor: colors.primary + '14' },
  catalogDisabled: { opacity: 0.5, borderColor: colors.error, backgroundColor: colors.error + '22' },
  catalogImageWrap: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  catalogImage: { width: 44, height: 44 },
  catalogName: { color: colors.text, fontSize: 12, fontWeight: "800", lineHeight: 14 },
  catalogWatts: { color: colors.primary, fontSize: 12, fontWeight: "800", marginTop: 2 },
  catalogArea: { color: colors.textSecondary, fontSize: 12 },
  advisableTag: { color: colors.primary, fontSize: 12, fontWeight: "800", marginTop: 2 },
  notAdvisableTag: { color: colors.error, fontSize: 12, fontWeight: "800", marginTop: 2 },
});

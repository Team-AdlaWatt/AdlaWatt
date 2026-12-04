import { Ionicons } from "@expo/vector-icons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";

import OverloadModal from "@/components/forms/OverloadModal";
import UnpluggedPopupModal from "@/components/forms/UnpluggedPopupModal";
import MandatoryRegisterPanel, {
  type AdviceLevel,
  type MandatoryRegisterPayload,
  type PlugInDetection,
} from "@/components/forms/MandatoryRegisterPanel";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import Copyright from "@/components/ui/Copyright";
import AppText from "@/components/ui/AppText";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import { useLoadDetection } from "@/hooks/useLoadDetection";
import { BATTERY_RESERVE_WH, LOAD_BASELINE_W } from "@/constants/battery";
import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";
import { useScreenPadding } from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { useMonitoringContext } from "@/context/MonitoringContext";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { logPower } from "@/services/activityLogService";
import { fetchSelectedElectronics } from "@/services/electronicsService";
import { uploadElectronicsPhoto } from "@/services/electronicsPhotoService";
import { evaluateSelection } from "@/services/recommendationSelection";
import { getSystemFlowMetrics } from "@/services/systemFlow";

type SelectedElectronics = {
  id: string;
  name: string;
  watts: number;
  area: string;
  imageUrl?: string | null;
  source?: "catalog" | "custom";
  appId?: string | null;
  catalogKey?: string | null;
};

type ElectronicsStatus = "advisable" | "care" | "notAdvisable";
type SafetyFilter = "All" | "Safe" | "Caution" | "Blocked";

const FILTER_STATUS: Record<Exclude<SafetyFilter, "All">, ElectronicsStatus> = {
  Safe: "advisable",
  Caution: "care",
  Blocked: "notAdvisable",
};

// Mandatory pending queue auto-returns after 10s (prototype parity).
const MINIMIZE_REOPEN_MS = 10_000;

function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0m";
  if (hours >= 99) return "99h+";
  const h = Math.floor(hours);
  const min = Math.round((hours - h) * 60);
  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}

const toFinite = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

const SAFE_META = { label: "Safe", bg: "#DCFCE7", text: "#166534", border: "#0B7A4B" };
const CAUTION_META = { label: "Caution", bg: "#FEF3C7", text: "#92400E", border: "#D97706" };
const BLOCKED_META = { label: "Blocked", bg: "#FEE2E2", text: "#991B1B", border: "#DC2626" };


// Resolve bundled `adlawatt-icon` for default `image_url`.
async function resolveDefaultIconUri(): Promise<string | null> {
  try {
    const { Asset } = await import("expo-asset");
    const asset = Asset.fromModule(require("@/assets/images/adlawatt-icon.png"));
    await asset.downloadAsync();
    return asset.localUri ?? asset.uri ?? null;
  } catch {
    return null;
  }
}

export default function ElectronicsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const screenPadding = useScreenPadding();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToTop = useScrollToTopController(scrollRef);

  const { monitoring, stale, deviceOnline, dbReadingFresh, refresh: refreshMonitoring } =
    useMonitoringContext();

  const [electronicsRefreshing, setElectronicsRefreshing] = useState(false);
  const [selectedElectronics, setSelectedElectronics] = useState<SelectedElectronics[]>([]);
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>("All");

  // ---- Unplugged popup (prototype parity) ----
  const [unpluggedModalVisible, setUnpluggedModalVisible] = useState(false);
  const [unpluggedAppliance, setUnpluggedAppliance] = useState("");

  // ---- Mandatory register panel + pending queue ----
  const [mandatoryPanelVisible, setMandatoryPanelVisible] = useState(false);
  const [pendingDetections, setPendingDetections] = useState<PlugInDetection[]>([]);
  const [minimizeCountdown, setMinimizeCountdown] = useState(0);
  const pendingRef = useRef<PlugInDetection[]>([]);
  const mandatoryVisibleRef = useRef(false);
  const prevLoadRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ---- Overload detected panel ----
  const [overloadClearedKey, setOverloadClearedKey] = useState<string | null>(null);

  const isOnline = Boolean(deviceOnline) && !stale;
  const soc = toFinite(monitoring?.battery_level);
  const loadW = Math.max(0, toFinite(monitoring?.current_load) ?? 0);
  const solarW = Math.max(0, toFinite(monitoring?.solar_input) ?? 0);
  const usableWh = Math.max(0, toFinite(monitoring?.watt_hours) ?? 0);
  const voltage = Math.max(0, toFinite(monitoring?.voltage) ?? 0);

  const recommendationBattery = useMemo(
    () =>
      monitoring
        ? {
            soc: monitoring.battery_level ?? 0,
            voltage: monitoring.voltage ?? 0,
            remainingWh: monitoring.watt_hours ?? 0,
            dod: monitoring.dod_status ?? undefined,
            currentLoadW: monitoring.current_load ?? undefined,
          }
        : null,
    [monitoring],
  );

  const flowMetrics = useMemo(
    () =>
      getSystemFlowMetrics({
        soc,
        loadW,
        solarW,
        usableWh,
        energyStatus:
          soc == null ? "waiting" : soc <= 20 ? "critical" : soc <= 40 ? "warning" : "normal",
        online: isOnline,
      }),
    [soc, loadW, solarW, usableWh, isOnline],
  );

  const getElectronicsStatus = useCallback(
    (electronics: SelectedElectronics): ElectronicsStatus => {
      const evaluation = evaluateSelection(
        recommendationBattery,
        [
          {
            id: electronics.id,
            name: electronics.name,
            watts: String(electronics.watts),
            area: electronics.area,
            imageKey: null,
            imageUrl: electronics.imageUrl ?? null,
          },
        ],
        {
          deviceOnline: deviceOnline ?? false,
          readingFresh: dbReadingFresh,
          alternativesLimit: 0,
        },
      );
      if (evaluation.verdict === "notRecommended") return "notAdvisable";
      if (evaluation.verdict === "care") return "care";
      return "advisable";
    },
    [recommendationBattery, deviceOnline, dbReadingFresh],
  );

  const loadSelectedElectronics = useCallback(async () => {
    try {
      const items = await fetchSelectedElectronics();
      const mapped: SelectedElectronics[] = items.map((item) => ({
        id: item.id,
        name: item.name,
        watts: item.watts,
        area: item.area ?? "—",
        imageUrl: item.imageUrl ?? null,
        source: item.source,
        appId: item.appId ?? null,
        catalogKey: item.source === "catalog" ? item.id : null,
      }));
      setSelectedElectronics(mapped);
    } catch {
      setSelectedElectronics([]);
    }
  }, []);

  useTableRealtimeRefresh({
    table: "electronics",
    topic: "dashboard-electronics",
    onRefresh: loadSelectedElectronics,
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load on mount
    void loadSelectedElectronics();
  }, [loadSelectedElectronics]);

  useEffect(() => {
    const interval = setInterval(() => {
      void refreshMonitoring();
    }, 15000);
    return () => clearInterval(interval);
  }, [refreshMonitoring]);

  const effectiveFilter = (["All", "Safe", "Caution", "Blocked"] as SafetyFilter[]).includes(safetyFilter)
    ? safetyFilter
    : "All";

  const filteredElectronics = useMemo(
    () =>
      selectedElectronics.filter((e) => {
        if (effectiveFilter === "All") return true;
        return getElectronicsStatus(e) === FILTER_STATUS[effectiveFilter];
      }),
    [effectiveFilter, getElectronicsStatus, selectedElectronics],
  );

  const safePicks = useMemo(
    () =>
      selectedElectronics
        .filter((e) => getElectronicsStatus(e) === "advisable")
        .slice(0, 3),
    [selectedElectronics, getElectronicsStatus],
  );

  const totalLoadW = loadW;
  const netDrain = Math.max(1, totalLoadW - solarW);
  const sharedHours = isOnline && !flowMetrics.cutoff && totalLoadW > 0
    ? formatHours(usableWh / netDrain)
    : "—";

  // ==========================================================
  // CAPACITY VIOLATION (prototype checkCapacityViolation)
  // ==========================================================
  const capacityViolationFor = useCallback(
    (watts: number): string | null => {
      if (!flowMetrics.online) return "Device is offline — cannot add appliances.";
      if (flowMetrics.cutoff) return "Battery at 20% Reserve Cutoff — CANNOT be used! Recharge required.";
      const projectedTotal = totalLoadW + Math.max(0, watts);
      if (projectedTotal > flowMetrics.safeMaxW) {
        return `Total ${Math.round(projectedTotal)}W exceeds safe limit (${flowMetrics.safeMaxW}W${
          soc != null ? ` at ${Math.round(soc)}% SoC` : ""
        })!`;
      }
      return null;
    },
    [flowMetrics, totalLoadW, soc],
  );

  // ==========================================================
  // ADVICE PREVIEW PILL (Safe / Caution / Blocked)
  // ==========================================================
  const adviceFor = useCallback(
    (watts: number): AdviceLevel => {
      if (!flowMetrics.online) return { label: "Offline", bg: "#E5E7EB", text: "#374151" };
      if (flowMetrics.cutoff) return BLOCKED_META;
      if (capacityViolationFor(watts)) return { label: "Blocked", bg: BLOCKED_META.bg, text: BLOCKED_META.text };
      const evaluation = evaluateSelection(
        recommendationBattery,
        [{ id: "preview", name: "Appliance", watts: String(watts), area: "—", imageKey: null, imageUrl: null }],
        { deviceOnline: deviceOnline ?? false, readingFresh: dbReadingFresh, alternativesLimit: 0 },
      );
      if (evaluation.verdict === "notRecommended") return { label: "Blocked", bg: BLOCKED_META.bg, text: BLOCKED_META.text };
      if (evaluation.verdict === "care") return { label: "Caution", bg: CAUTION_META.bg, text: CAUTION_META.text };
      return { label: "Safe", bg: SAFE_META.bg, text: SAFE_META.text };
    },
    [flowMetrics, capacityViolationFor, recommendationBattery, deviceOnline, dbReadingFresh],
  );

  // ==========================================================
  // MANDATORY QUEUE HELPERS
  // ==========================================================
  const setPending = useCallback((next: PlugInDetection[]) => {
    pendingRef.current = next;
    setPendingDetections(next);
  }, []);

  const countdownRef = useRef(0);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    countdownRef.current = 0;
    setMinimizeCountdown(0);
  }, []);

  const openMandatoryPanel = useCallback(() => {
    clearCountdown();
    mandatoryVisibleRef.current = true;
    setMandatoryPanelVisible(true);
  }, [clearCountdown]);

  const startCountdown = useCallback(() => {
    clearCountdown();
    const seconds = MINIMIZE_REOPEN_MS / 1000;
    countdownRef.current = seconds;
    setMinimizeCountdown(seconds);
    countdownTimerRef.current = setInterval(() => {
      countdownRef.current -= 1;
      if (countdownRef.current <= 0) {
        clearCountdown();
        if (pendingRef.current.length > 0) {
          openMandatoryPanel();
        }
      } else {
        setMinimizeCountdown(countdownRef.current);
      }
    }, 1000);
  }, [clearCountdown, openMandatoryPanel]);

  useEffect(() => () => clearCountdown(), [clearCountdown]);

  // ---- Plug-in detection -> queue + mandatory panel ----
  const handlePlugDetected = useCallback(() => {
    const current = loadW;
    const prev = prevLoadRef.current ?? LOAD_BASELINE_W;
    const newTotal = Math.max(0, Math.round(current));
    const prevTotal = Math.max(0, Math.round(prev));
    const delta = Math.max(1, Math.round(newTotal - prevTotal));
    const detection: PlugInDetection = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      deltaWatts: delta,
      prevTotal,
      newTotal,
      suggestedName: "",
      currentLoadW: Math.max(0, current),
    };
    setPending([...pendingRef.current, detection]);
    if (!mandatoryVisibleRef.current) openMandatoryPanel();
  }, [loadW, setPending, openMandatoryPanel]);

  useLoadDetection({
    loadW,
    lastSeenAt: monitoring?.last_seen ?? null,
    enabled: isOnline && flowMetrics.online && !mandatoryPanelVisible,
    onConfirmed: handlePlugDetected,
  });

  // Track previous load for prev->new totals. Runs after
  // useLoadDetection's own effect so onConfirmed sees the
  // previous value in prevLoadRef.
  useEffect(() => {
    prevLoadRef.current = loadW;
  }, [loadW]);

  const onMandatoryMinimize = useCallback(() => {
    mandatoryVisibleRef.current = false;
    setMandatoryPanelVisible(false);
    startCountdown();
  }, [startCountdown]);

  // ---- Mandatory registration submit ----
  const handleMandatoryRegister = useCallback(
    async (payload: MandatoryRegisterPayload) => {
      try {
        const user = await getAuthenticatedUserSafe();
        if (!user) throw new Error("You must be signed in to register electronics.");

        let error: { message: string } | null = null;
        // Upload chosen image; else use default `adlawatt-icon`, uploaded to `image_url`.
        let imageUrl: string | null = null;
        const localUri = payload.imageUri ?? (await resolveDefaultIconUri());
        if (localUri) {
          const upload = await uploadElectronicsPhoto(user.id, localUri, payload.imageMimeType ?? undefined);
          if (upload.success && upload.url) imageUrl = upload.url;
        }
        if (payload.source === "catalog" && payload.catalogKey) {
          const result = await supabase.from("electronics").upsert({
            user_id: user.id,
            electronics_name: payload.name.trim(),
            type: "given",
            catalog_key: payload.catalogKey,
            watts: payload.watts,
            area: payload.area ?? null,
            image_url: imageUrl,
            selection: true,
          }, { onConflict: "user_id,catalog_key" });
          error = result.error;
        } else {
          const result = await supabase.from("electronics").insert({
            user_id: user.id,
            electronics_name: payload.name.trim(),
            type: "custom",
            watts: payload.watts,
            area: payload.area ?? null,
            image_url: imageUrl,
            selection: true,
          });
          error = result.error;
        }
        if (error) throw new Error(error.message);

        const rest = pendingRef.current.slice(1);
        setPending(rest);
        clearCountdown();
        mandatoryVisibleRef.current = rest.length > 0;
        setMandatoryPanelVisible(rest.length > 0);
        await loadSelectedElectronics();
      } catch (error) {
        // Keep mandatory pending + form for retry; surface via console.
        console.error("Mandatory registration failed", error);
        mandatoryVisibleRef.current = true;
        setMandatoryPanelVisible(true);
      }
    },
    [setPending, clearCountdown, loadSelectedElectronics],
  );

  // ==========================================================
  // OVERLOAD DETECTED
  // ==========================================================
  const safeMaxW = flowMetrics.safeMaxW;
  const overloadActive = flowMetrics.online && !flowMetrics.cutoff && safeMaxW >= 0 && totalLoadW > safeMaxW;
  const overW = Math.max(1, Math.round(totalLoadW - safeMaxW));
  const overloadKey = overloadActive ? `o:${Math.round(totalLoadW)}:${Math.round(safeMaxW)}` : null;
  const overloadVisible = overloadActive && overloadClearedKey !== overloadKey;

  const minsLeft = usableWh > 0 && totalLoadW > 0 ? Math.max(1, Math.round((usableWh / totalLoadW) * 60)) : 0;
  const ampsFromBattery = voltage > 0 ? (totalLoadW / voltage).toFixed(1) : "—";
  const overloadReason = `Total ${Math.round(totalLoadW)}W exceeds safe limit (${safeMaxW}W${
    soc != null ? ` at ${Math.round(soc)}% SoC` : ""
  })!`;
  const consequence1 = flowMetrics.cutoff
    ? "Battery is ALREADY at 20% cutoff — cannot be used!"
    : `Battery will hit 20% cutoff in just ${minsLeft} minutes!`;
  const consequence2 = `Drawing ${ampsFromBattery} A from battery bank — heats cells & inverter!`;

  useEffect(() => {
    if (overloadVisible) {
      logPower.overload(totalLoadW);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overloadKey]);

  const clearOverload = useCallback(() => {
    setOverloadClearedKey(overloadKey);
  }, [overloadKey]);

  const handleOverloadUnplug = useCallback(() => {
    const name = pendingRef.current[0]?.suggestedName || "Appliance";
    clearOverload();
    setUnpluggedAppliance(name);
    setUnpluggedModalVisible(true);
    void loadSelectedElectronics();
  }, [clearOverload, loadSelectedElectronics]);

  const handleOverloadCutoff = useCallback(() => {
    // Prototype parity + activity log. No relay/AC-cutoff backend in app.
    clearOverload();
    void loadSelectedElectronics();
  }, [clearOverload, loadSelectedElectronics]);

  // ---- Unplug (existing behavior) ----
  const handleUnplug = useCallback(
    async (item: SelectedElectronics) => {
      setUnpluggedAppliance(item.name);
      setUnpluggedModalVisible(true);
      try {
        const user = await getAuthenticatedUserSafe();
        if (!user) return;
        await supabase
          .from("electronics")
          .update({ selection: false })
          .eq("user_id", user.id)
          .eq("app_id", item.id);
      } catch {
        // ignore
      } finally {
        void loadSelectedElectronics();
      }
    },
    [loadSelectedElectronics],
  );

  const statusMeta = (status: ElectronicsStatus) => {
    switch (status) {
      case "advisable":
        return SAFE_META;
      case "care":
        return CAUTION_META;
      case "notAdvisable":
        return BLOCKED_META;
    }
  };

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      <NavBar />

      <PullRefreshScroll
        scrollRef={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[styles.content, { paddingHorizontal: screenPadding }]}
        showsVerticalScrollIndicator={false}
        onScroll={scrollToTop.reportScroll}
        refreshing={electronicsRefreshing}
        onRefresh={async () => {
          setElectronicsRefreshing(true);
          await Promise.all([refreshMonitoring(), loadSelectedElectronics()]);
          setElectronicsRefreshing(false);
        }}
        refreshLabel={t("dashboard.common.pullToRefresh")}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* TOP TITLE CARD — unchanged */}
        <ScreenHeaderCard
          title={t("dashboard.home.electronicsRecommendation")}
          subtitle={t("dashboard.home.electronicsSubtitle")}
        />

        {/* 1. RECOMMENDATION */}
        <View
          style={[
            styles.recCard,
            {
              backgroundColor: flowMetrics.cutoff ? "#991B1B" : "#0B7A4B",
            },
          ]}
        >
          <View style={styles.recHeader}>
            <View style={styles.recTitleRow}><Ionicons name="star-outline" size={14} color="#FFFFFF" /><AppText style={styles.recTitle}>What Can I Run Now?</AppText></View>
            <View style={styles.recBadge}>
              <AppText style={[styles.recBadgeText, { color: flowMetrics.cutoff ? "#991B1B" : "#0B7A4B" }]}>
                {!isOnline ? "Offline" : flowMetrics.cutoff ? "20% Cutoff" : `Cap: ${flowMetrics.safeMaxW} W`}
              </AppText>
            </View>
          </View>
          <AppText style={styles.recBody}>
            {!isOnline
              ? "Device is offline. Showing last known data."
              : flowMetrics.cutoff
                ? `Battery hit 20% protected reserve (${BATTERY_RESERVE_WH} Wh). Recharge before running any appliances!`
                : `Remaining capacity: ${flowMetrics.headroomW} W (Advisory: ≤${flowMetrics.advisoryW} W).`}
          </AppText>
          {isOnline && !flowMetrics.cutoff && safePicks.length > 0 ? (
            <View style={styles.safePicksRow}>
              {safePicks.map((p) => (
                <View key={p.id} style={styles.safePickChip}>
                  <View style={styles.safePickInner}><Ionicons name="checkmark-circle-outline" size={12} color="#0B7A4B" /><AppText style={styles.safePickText}>{p.name} ({p.watts}W)</AppText></View>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* 2. CURRENTLY PLUGGED IN */}
        <View style={styles.pluggedCard}>
          <View style={styles.pluggedHeaderRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.sectionTitleRow}><Ionicons name="power-outline" size={14} color={colors.text} /><AppText style={styles.sectionTitle}>Currently Plugged In ({selectedElectronics.length})</AppText></View>
              <AppText style={styles.sectionSub}>
                {isOnline && !flowMetrics.cutoff && totalLoadW > 0
                  ? `Remaining Runtime Together: ${sharedHours}`
                  : "Auto-tracked when outlet detects > 8W"}
              </AppText>
            </View>
            <View style={styles.autoDetectBadge}>
              <AppText style={styles.autoDetectText}>Outlet Auto-Detect</AppText>
            </View>
          </View>

          {selectedElectronics.length === 0 ? (
            <View style={styles.emptyPlugged}>
              <AppText style={styles.emptyPluggedText}>
                {!isOnline
                  ? "Device is offline."
                  : flowMetrics.cutoff
                    ? "Locked at 20% SoC — recharge required."
                    : "Nothing detected on the outlet yet. Wait for outlet detection (> 8W)."}
              </AppText>
            </View>
          ) : (
            selectedElectronics.map((item) => {
              const status = getElectronicsStatus(item);
              const meta = statusMeta(status);
              const soloHours = isOnline && item.watts > 0 ? formatHours(usableWh / item.watts) : "—";
              const imageSource = item.imageUrl
                ? { uri: item.imageUrl }
                : CATALOG_IMAGES[item.catalogKey ?? item.id] ?? CATALOG_IMAGES["default"];
              return (
                <View key={item.id} style={styles.pluggedItem}>
                  {imageSource ? (
                    <Image source={imageSource} style={styles.pluggedImg} />
                  ) : (
                    <View style={[styles.pluggedImg, styles.pluggedImgFallback]}>
                      <Ionicons name="flash-outline" size={20} color="#6B7280" />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.pluggedItemTop}>
                      <AppText style={styles.pluggedName} numberOfLines={1}>{item.name}</AppText>
                      <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                        <AppText style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</AppText>
                      </View>
                    </View>
                    <View style={styles.pluggedWattsRow}>
                      <AppText style={styles.pluggedWatts}>{item.watts} W</AppText>
                      <Ionicons name="time-outline" size={12} color="#0B7A4B" />
                      <AppText style={styles.pluggedWatts}>{sharedHours} left together</AppText>
                    </View>
                    <AppText style={styles.pluggedMeta}>(or {soloHours} alone) • {item.area || "—"}</AppText>
                  </View>
                  <Pressable
                    style={styles.unplugBtn}
                    onPress={() => void handleUnplug(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Unplug ${item.name}`}
                  >
                    <AppText style={styles.unplugBtnText}>Unplug</AppText>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>

        {/* 3. APPLIANCE ADVISABILITY GUIDE (existing electronics + images; nothing removed) */}
        <View style={styles.guideSection}>
          <AppText style={styles.sectionTitle}>Appliance Advisability Guide (Reference Only)</AppText>
          <View style={styles.filterRow}>
            {(["All", "Safe", "Caution", "Blocked"] as SafetyFilter[]).map((f) => {
              const active = effectiveFilter === f;
              return (
                <Pressable
                  key={f}
                  onPress={() => setSafetyFilter(f)}
                  style={[
                    styles.filterChip,
                    active ? styles.filterChipActive : styles.filterChipInactive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <AppText style={[styles.filterChipText, active ? styles.filterChipTextActive : styles.filterChipTextInactive]}>
                    {f}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={{ gap: 8 }}>
            {filteredElectronics.map((item) => {
              const status = getElectronicsStatus(item);
              const meta = statusMeta(status);
              const blocked = status === "notAdvisable";
              const estIfAdded = isOnline && !blocked
                ? formatHours(usableWh / Math.max(1, totalLoadW + item.watts))
                : "—";
              const imageSource = item.imageUrl
                ? { uri: item.imageUrl }
                : CATALOG_IMAGES[item.catalogKey ?? item.id] ?? CATALOG_IMAGES["default"];
              return (
                <View
                  key={`guide-${item.id}`}
                  style={[
                    styles.guideItem,
                    { borderColor: meta.border, opacity: blocked ? 0.82 : 1 },
                  ]}
                >
                  {imageSource ? (
                    <Image source={imageSource} style={styles.guideImg} />
                  ) : (
                    <View style={[styles.guideImg, styles.pluggedImgFallback]}>
                      <Ionicons name="flash-outline" size={18} color="#6B7280" />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.pluggedItemTop}>
                      <AppText style={styles.pluggedName} numberOfLines={1}>{item.name}</AppText>
                      <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                        <AppText style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</AppText>
                      </View>
                    </View>
                    <AppText style={styles.guideMeta}>
                      <AppText style={{ fontWeight: "800" }}>{item.watts} W</AppText>
                      {` • ${status === "advisable" ? "Safe to use" : status === "care" ? "Use with care" : "Not advisable now"}`}
                      {!blocked ? ` • ~${estIfAdded}` : ""}
                    </AppText>
                  </View>
                </View>
              );
            })}
            {filteredElectronics.length === 0 ? (
              <View style={styles.emptyPlugged}>
                <AppText style={styles.emptyPluggedText}>No electronics match this filter.</AppText>
              </View>
            ) : null}
          </View>
        </View>

        <Copyright />
      </PullRefreshScroll>

      {/* MANDATORY PENDING QUEUE BANNER (10s auto-return) */}
      {!mandatoryPanelVisible && pendingDetections.length > 0 ? (
        <Pressable
          style={styles.pendingBanner}
          onPress={openMandatoryPanel}
          accessibilityRole="button"
          accessibilityLabel={`${pendingDetections.length} mandatory entry pending. Open now.`}
        >
          <View style={styles.pendingLeft}>
            <View style={styles.pendingDot} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText style={styles.pendingTitle} numberOfLines={1}>
                {`${pendingDetections.length} Mandatory Entry Pending`}
              </AppText>
              <AppText style={styles.pendingSub} numberOfLines={1}>
                {minimizeCountdown > 0 ? `Re-opening in ${minimizeCountdown}s...` : "Tap to open"}
              </AppText>
            </View>
          </View>
          <View style={styles.pendingBtn}>
            <AppText style={styles.pendingBtnText}>Open Now</AppText>
          </View>
        </Pressable>
      ) : null}

      {/* MANDATORY REGISTER ELECTRONICS PANEL (every detected plug-in) */}
      <MandatoryRegisterPanel
        visible={mandatoryPanelVisible}
        detection={pendingDetections[0] ?? null}
        queueCount={pendingDetections.length}
        capacityViolationFor={capacityViolationFor}
        adviceFor={adviceFor}
        currentLoadW={loadW}
        onSubmit={(payload) => void handleMandatoryRegister(payload)}
        onMinimize={onMandatoryMinimize}
      />

      {/* OVERLOAD DETECTED PANEL */}
      <OverloadModal
        visible={overloadVisible}
        onClose={clearOverload}
        onUnplug={handleOverloadUnplug}
        onCutoff={handleOverloadCutoff}
        applianceName={pendingDetections[0]?.suggestedName}
        watts={overW}
        totalLoadW={totalLoadW}
        reason={overloadReason}
        consequence1={consequence1}
        consequence2={consequence2}
      />

      <UnpluggedPopupModal
        visible={unpluggedModalVisible}
        applianceName={unpluggedAppliance}
        onClose={() => setUnpluggedModalVisible(false)}
        onConfirm={() => setUnpluggedModalVisible(false)}
      />
    </ScreenContainer2>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: { flex: 1, backgroundColor: colors.background },
    content: { paddingTop: DashboardMedium.dashboard.sectionSpacing, paddingBottom: 24, gap: DashboardMedium.dashboard.sectionSpacing },
    recCard: { borderRadius: 16, padding: 14, gap: 8 },
    recHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    recTitle: { color: "#FFFFFF", fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.3, flexShrink: 1 },
    recTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
    recBadge: { backgroundColor: "#FAF8F0", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    recBadgeText: { fontSize: 12, fontWeight: "800" },
    recBody: { color: "rgba(255,255,255,0.95)", fontSize: 12, lineHeight: 18 },
    safePicksRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 },
    safePickChip: { backgroundColor: "#FAF8F0", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    safePickInner: { flexDirection: "row", alignItems: "center", gap: 4 },
    safePickText: { color: "#0B7A4B", fontSize: 12, fontWeight: "800" },

    pluggedCard: { backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#0B7A4B", borderRadius: 16, padding: 14, gap: 10 },
    pluggedHeaderRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    sectionTitle: { color: colors.text, fontSize: 13, fontWeight: "800", flexShrink: 1 },
    sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
    sectionSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
    autoDetectBadge: { backgroundColor: "#E6F4EA", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
    autoDetectText: { color: "#0B7A4B", fontSize: 12, fontWeight: "800" },
    emptyPlugged: { backgroundColor: "#FAF8F0", borderRadius: 12, padding: 12 },
    emptyPluggedText: { color: colors.textSecondary, fontSize: 12, textAlign: "center" },
    pluggedItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FAF8F0", borderWidth: 1, borderColor: "#D5CCA8", borderRadius: 12, padding: 10 },
    pluggedImg: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: "#D5CCA8" },
    pluggedImgFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#EFE9D2" },
    pluggedItemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    pluggedName: { color: colors.text, fontSize: 12, fontWeight: "800", flex: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: "800" },
    pluggedWatts: { color: "#0B7A4B", fontSize: 12, fontWeight: "700" },
    pluggedWattsRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
    pluggedMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 1 },
    unplugBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#E5484D", backgroundColor: "#FFFFFF", minHeight: 36, justifyContent: "center" },
    unplugBtnText: { color: "#E5484D", fontSize: 12, fontWeight: "800" },

    guideSection: { gap: 8 },
    filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
    filterChipActive: { backgroundColor: "#0B7A4B", borderColor: "#0B7A4B" },
    filterChipInactive: { backgroundColor: "#FFFFFF", borderColor: "#0B7A4B" },
    filterChipText: { fontSize: 12, fontWeight: "800" },
    filterChipTextActive: { color: "#FFFFFF" },
    filterChipTextInactive: { color: colors.text },
    guideItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FFFFFF", borderWidth: 2, borderRadius: 16, padding: 10 },
    guideImg: { width: 44, height: 44, borderRadius: 12 },
    guideMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },

    // Mandatory pending queue banner (prototype parity)
    pendingBanner: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: "#FEF3C7",
      borderTopWidth: 2,
      borderTopColor: "#D97706",
      zIndex: 50,
      elevation: 50,
    },
    pendingLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 },
    pendingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#DC2626" },
    pendingTitle: { color: "#92400E", fontSize: 12, fontWeight: "800" },
    pendingSub: { color: "#92400E", fontSize: 12, fontWeight: "600", opacity: 0.95 },
    pendingBtn: { backgroundColor: "#D97706", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    pendingBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  });

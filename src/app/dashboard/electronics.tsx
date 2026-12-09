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
  DeviceEventEmitter,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";


import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import Copyright from "@/components/ui/Copyright";
import AppText from "@/components/ui/AppText";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import {
  BATTERY_RESERVE_WH,
  INVERTER_IDLE_W,
} from "@/constants/battery";
import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";
import { useScreenPadding } from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { useMonitoringContext } from "@/context/MonitoringContext";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { fetchSelectedElectronics } from "@/services/electronicsService";
import {
  ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
  ELECTRONICS_RENDERED_RESTORE_EVENT,
  emitElectronicsUnplugged,
  type RenderedElectronicRestore,
} from "@/services/electronicsEvents";
import { evaluateSelection } from "@/services/recommendationSelection";
import { getSystemFlowMetrics } from "@/services/systemFlow";
import { formatHours } from "@/utils/formatHours";
import { renderedSharedHours } from "@/utils/renderedSharedHours";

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

// Resolve electronics image. Catalog items ALWAYS use the
// bundled per-catalog image (CATALOG_IMAGES[key]) so a stray
// `image_url` (e.g. old default icon) can't shadow it; custom
// items use their uploaded `imageUrl`, then catalog/default.
function imageSourceFor(item: {
  id: string;
  source?: "catalog" | "custom" | string;
  catalogKey?: string | null;
  imageUrl?: string | null;
}) {
  const key = item.catalogKey ?? item.id;
  const catalog = CATALOG_IMAGES[key];

  if (item.source === "catalog" && catalog) {
    return catalog;
  }

  if (item.imageUrl) {
    return { uri: item.imageUrl };
  }

  return catalog ?? CATALOG_IMAGES["default"];
}

function renderedElectronicFromRestore(
  item: RenderedElectronicRestore,
): SelectedElectronics {
  return {
    id: item.id,
    name: item.name,
    watts: item.watts,
    area: item.area,
    imageUrl: item.imageUrl ?? null,
    source: item.source === "catalog" ? "catalog" : "custom",
    appId: item.appId ?? null,
    catalogKey: item.catalogKey ?? null,
  };
}

function renderedElectronicMatches(
  a: SelectedElectronics,
  b: SelectedElectronics,
): boolean {
  return (
    a.id === b.id ||
    (!!a.appId && !!b.appId && a.appId === b.appId) ||
    (!!a.catalogKey &&
      !!b.catalogKey &&
      a.catalogKey === b.catalogKey)
  );
}

const FILTER_STATUS: Record<Exclude<SafetyFilter, "All">, ElectronicsStatus> = {
  Safe: "advisable",
  Caution: "care",
  Blocked: "notAdvisable",
};


const toFinite = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

const SAFE_META = { label: "Safe", bg: "#DCFCE7", text: "#166534", border: "#0B7A4B" };
const CAUTION_META = { label: "Caution", bg: "#FEF3C7", text: "#92400E", border: "#D97706" };
const BLOCKED_META = { label: "Blocked", bg: "#FEE2E2", text: "#991B1B", border: "#DC2626" };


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
  const removedRenderedElectronicsRef = useRef<SelectedElectronics[]>([]);

  const isOnline = Boolean(deviceOnline) && !stale;
  const soc = toFinite(monitoring?.battery_level);
  const loadW = Math.max(0, toFinite(monitoring?.current_load) ?? 0);
  const solarW = Math.max(0, toFinite(monitoring?.solar_input) ?? 0);
  const usableWh = Math.max(0, toFinite(monitoring?.watt_hours) ?? 0);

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

      const locallyRemoved = removedRenderedElectronicsRef.current;
      const visibleMapped = mapped.filter(
        (item) =>
          !locallyRemoved.some((removed) =>
            renderedElectronicMatches(removed, item),
          ),
      );
      setSelectedElectronics(visibleMapped);
    } catch {
      // Preserve currently rendered local changes if a refresh cannot read DB.
    }
  }, []);

  useTableRealtimeRefresh({
    table: "electronics",
    topic: "dashboard-electronics",
    onRefresh: loadSelectedElectronics,
  });

  useEffect(() => {
    void loadSelectedElectronics();
  }, [loadSelectedElectronics]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      () => {
        void loadSelectedElectronics();
      },
    );
    return () => subscription.remove();
  }, [loadSelectedElectronics]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      ELECTRONICS_RENDERED_RESTORE_EVENT,
      (item: RenderedElectronicRestore) => {
        const restored = renderedElectronicFromRestore(item);
        removedRenderedElectronicsRef.current =
          removedRenderedElectronicsRef.current.filter(
            (removed) => !renderedElectronicMatches(removed, restored),
          );
        setSelectedElectronics((current) =>
          current.some((rendered) =>
            renderedElectronicMatches(rendered, restored),
          )
            ? current
            : [...current, restored],
        );
      },
    );
    return () => subscription.remove();
  }, []);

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
  const sharedHours = renderedSharedHours({
    renderedElectronics: selectedElectronics,
    solarW,
    usableWh,
    online: isOnline,
    cutoff: flowMetrics.cutoff,
    inverterW: INVERTER_IDLE_W,
  });

  // ==========================================================
  // UNPLUG (SHARED CUTOFF + UNPLUG PANELS LIVE IN LAYOUT)
  // ==========================================================
  // ---- Unplug: rendered list only; database remains unchanged. ----
  const handleUnplug = useCallback((item: SelectedElectronics) => {
    removedRenderedElectronicsRef.current = [
      ...removedRenderedElectronicsRef.current.filter(
        (removed) => !renderedElectronicMatches(removed, item),
      ),
      item,
    ];
    setSelectedElectronics((current) =>
      current.filter((rendered) => rendered.id !== item.id),
    );
    emitElectronicsUnplugged(item.name);
  }, []);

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
                ? `Battery hit 20% protected reserve (${BATTERY_RESERVE_WH} Wh). Recharge before running any electronicss!`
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
                {isOnline && !flowMetrics.cutoff && selectedElectronics.length > 0
                  ? `Remaining Runtime Together: ${sharedHours}`
                  : "Auto-tracked when outlet detects > 7W"}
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
                    : "Nothing detected on the outlet yet. Wait for outlet detection (> 7W)."}
              </AppText>
            </View>
          ) : (
            selectedElectronics.map((item) => {
              const soloHours = isOnline && item.watts > 0 ? formatHours(usableWh / item.watts) : "—";
              const imageSource = imageSourceFor(item);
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

        {/* 3. ELECTRONICS ADVISORY GUIDE (existing electronics + images; nothing removed) */}
        <View style={styles.guideSection}>
          <AppText style={styles.sectionTitle}>Electronics Advisory Guide (Reference Only)</AppText>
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
              const imageSource = imageSourceFor(item);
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
    recBadge: { backgroundColor: colors.elevated, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    recBadgeText: { fontSize: 12, fontWeight: "800" },
    recBody: { color: "rgba(255,255,255,0.95)", fontSize: 12, lineHeight: 18 },
    safePicksRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 },
    safePickChip: { backgroundColor: colors.elevated, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    safePickInner: { flexDirection: "row", alignItems: "center", gap: 4 },
    safePickText: { color: "#0B7A4B", fontSize: 12, fontWeight: "800" },

    pluggedCard: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary, borderRadius: 16, padding: 14, gap: 10 },
    pluggedHeaderRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    sectionTitle: { color: colors.text, fontSize: 13, fontWeight: "800", flexShrink: 1 },
    sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
    sectionSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
    autoDetectBadge: { backgroundColor: "#E6F4EA", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
    autoDetectText: { color: "#0B7A4B", fontSize: 12, fontWeight: "800" },
    emptyPlugged: { backgroundColor: colors.elevated, borderRadius: 12, padding: 12 },
    emptyPluggedText: { color: colors.textSecondary, fontSize: 12, textAlign: "center" },
    pluggedItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10 },
    pluggedImg: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.dashboard.gridBorder },
    pluggedImgFallback: { alignItems: "center", justifyContent: "center", backgroundColor: colors.selectedWash },
    pluggedItemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    pluggedName: { color: colors.text, fontSize: 12, fontWeight: "800", flex: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: "800" },
    pluggedWatts: { color: "#0B7A4B", fontSize: 12, fontWeight: "700" },
    pluggedWattsRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
    pluggedMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 1 },
    unplugBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.error, backgroundColor: colors.surface, minHeight: 36, justifyContent: "center" },
    unplugBtnText: { color: colors.error, fontSize: 12, fontWeight: "800" },

    guideSection: { gap: 8 },
    filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
    filterChipActive: { backgroundColor: "#0B7A4B", borderColor: colors.primary },
    filterChipInactive: { backgroundColor: colors.surface, borderColor: colors.primary },
    filterChipText: { fontSize: 12, fontWeight: "800" },
    filterChipTextActive: { color: "#FFFFFF" },
    filterChipTextInactive: { color: colors.text },
    guideItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderWidth: 2, borderRadius: 16, padding: 10 },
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

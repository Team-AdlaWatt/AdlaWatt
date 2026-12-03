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

import ElectronicsModal from "@/components/forms/ElectronicsModal";
import PlugInLoadModal from "@/components/forms/PlugInLoadModal";
import UnpluggedPopupModal from "@/components/forms/UnpluggedPopupModal";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import Copyright from "@/components/ui/Copyright";
import AppText from "@/components/ui/AppText";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import { BATTERY_RESERVE_WH } from "@/constants/battery";
import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";
import { useScreenPadding } from "@/constants/sizing";
import { useMonitoringContext } from "@/context/MonitoringContext";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { fetchSelectedElectronics } from "@/services/electronicsService";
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
type SafetyFilter = "All" | "Safe" | "Careful" | "Not Advisable";

const FILTER_STATUS: Record<Exclude<SafetyFilter, "All">, ElectronicsStatus> = {
  Safe: "advisable",
  Careful: "care",
  "Not Advisable": "notAdvisable",
};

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
  const [electronicsModalVisible, setElectronicsModalVisible] = useState(false);
  const [plugInModalVisible, setPlugInModalVisible] = useState(false);
  const [unpluggedModalVisible, setUnpluggedModalVisible] = useState(false);
  const [unpluggedAppliance, setUnpluggedAppliance] = useState("");
  const [selectedElectronics, setSelectedElectronics] = useState<SelectedElectronics[]>([]);
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>("All");
  const [selectionBlocked] = useState(false);
  const [selectionBlockedReason] = useState<string | null>(null);
  const [unlistedLoadDetected] = useState(false);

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
        watts: item.wattMax,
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

  const effectiveFilter = (["All", "Safe", "Careful", "Not Advisable"] as SafetyFilter[]).includes(safetyFilter)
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

  const handlePlugInSubmit = useCallback(
    async (payload: { name: string; watts: number; area: string }) => {
      setPlugInModalVisible(false);
      try {
        const user = await getAuthenticatedUserSafe();
        if (!user) return;
        await supabase.from("electronics").insert({
          user_id: user.id,
          electronics_name: payload.name.trim(),
          type: "custom",
          wattage_min: payload.watts,
          wattage_max: payload.watts,
          image_url: null,
          selection: true,
        });
      } catch {
        // ignore - refresh will show current state
      } finally {
        void loadSelectedElectronics();
      }
    },
    [loadSelectedElectronics],
  );

  const handleUnplug = useCallback(
    async (item: SelectedElectronics) => {
      setUnpluggedAppliance(item.name);
      setUnpluggedModalVisible(true);
      try {
        const user = await getAuthenticatedUserSafe();
        if (!user) return;
        // Best-effort deselect: custom -> selection false; catalog -> remove via save RPC pattern is complex.
        // For simplicity, set selection false directly.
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
        return { label: "Safe", bg: "#DCFCE7", text: "#166534", border: "#0B7A4B" };
      case "care":
        return { label: "Caution", bg: "#FEF3C7", text: "#92400E", border: "#D97706" };
      case "notAdvisable":
        return { label: "Blocked", bg: "#FEE2E2", text: "#991B1B", border: "#DC2626" };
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
        {/* TOP TITLE CARD */}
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
            <AppText style={styles.recTitle}>★ What Can I Run Now?</AppText>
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
                  <AppText style={styles.safePickText}>✅ {p.name} ({p.watts}W)</AppText>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* 2. CURRENTLY PLUGGED IN */}
        <View style={styles.pluggedCard}>
          <View style={styles.pluggedHeaderRow}>
            <View style={{ flex: 1 }}>
              <AppText style={styles.sectionTitle}>🔌 Currently Plugged In ({selectedElectronics.length})</AppText>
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

          <Pressable
            style={styles.addPlugBtn}
            onPress={() => setPlugInModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Add plugged electronics"
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.onPrimary} />
            <AppText style={styles.addPlugBtnText}>Add Plugged Electronics</AppText>
          </Pressable>

          {selectedElectronics.length === 0 ? (
            <View style={styles.emptyPlugged}>
              <AppText style={styles.emptyPluggedText}>
                {!isOnline
                  ? "Device is offline."
                  : flowMetrics.cutoff
                    ? "Locked at 20% SoC — recharge required."
                    : "Nothing detected on the outlet yet. Add plugged electronics or wait for outlet detection (> 8W)."}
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
                    <AppText style={styles.pluggedWatts}>
                      {item.watts} W • ⏱️ {sharedHours} left together
                    </AppText>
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

        {/* 3. READ-ONLY APPLIANCE POWER GUIDE */}
        <View style={styles.guideSection}>
          <AppText style={styles.sectionTitle}>Appliance Advisability Guide (Reference Only)</AppText>
          <View style={styles.filterRow}>
            {(["All", "Safe", "Careful", "Not Advisable"] as SafetyFilter[]).map((f) => {
              const active = effectiveFilter === f;
              const label = f === "Safe" ? "✅ Safe" : f === "Careful" ? "⚠️ Caution" : f === "Not Advisable" ? "🚫 Blocked" : "All";
              return (
                <Pressable
                  key={f}
                  onPress={() => setSafetyFilter(f)}
                  style={[
                    styles.filterChip,
                    active ? styles.filterChipActive : styles.filterChipInactive,
                  ]}
                >
                  <AppText style={[styles.filterChipText, active ? styles.filterChipTextActive : styles.filterChipTextInactive]}>
                    {label}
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

      <PlugInLoadModal
        visible={plugInModalVisible}
        onClose={() => setPlugInModalVisible(false)}
        onSubmit={(payload) => void handlePlugInSubmit(payload)}
      />

      <UnpluggedPopupModal
        visible={unpluggedModalVisible}
        applianceName={unpluggedAppliance}
        onClose={() => setUnpluggedModalVisible(false)}
        onConfirm={() => setUnpluggedModalVisible(false)}
      />

      <ElectronicsModal
        visible={electronicsModalVisible}
        mode={unlistedLoadDetected ? "forced" : "standard"}
        onClose={() => setElectronicsModalVisible(false)}
        onSave={() => { void loadSelectedElectronics(); }}
        onDone={() => { void loadSelectedElectronics(); }}
        onCustomAdd={() => { void loadSelectedElectronics(); }}
        onCustomUpdate={() => { void loadSelectedElectronics(); }}
        onCustomDelete={() => { void loadSelectedElectronics(); }}
        selectedElectronics={selectedElectronics as any}
        selectionBlocked={selectionBlocked}
        blockedReason={selectionBlockedReason}
        batteryState={recommendationBattery}
        deviceOnline={deviceOnline ?? false}
        reserveBlocked={flowMetrics.cutoff}
      />
    </ScreenContainer2>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: { flex: 1, backgroundColor: colors.background },
    content: { paddingTop: 16, paddingBottom: 24, gap: 14 },
    recCard: { borderRadius: 16, padding: 14, gap: 8 },
    recHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    recTitle: { color: "#FFFFFF", fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.3 },
    recBadge: { backgroundColor: "#FAF8F0", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    recBadgeText: { fontSize: 11, fontWeight: "800" },
    recBody: { color: "rgba(255,255,255,0.95)", fontSize: 12, lineHeight: 18 },
    safePicksRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 },
    safePickChip: { backgroundColor: "#FAF8F0", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    safePickText: { color: "#0B7A4B", fontSize: 11, fontWeight: "800" },

    pluggedCard: { backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#0B7A4B", borderRadius: 16, padding: 14, gap: 10 },
    pluggedHeaderRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    sectionTitle: { color: colors.text, fontSize: 13, fontWeight: "800" },
    sectionSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
    autoDetectBadge: { backgroundColor: "#E6F4EA", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" },
    autoDetectText: { color: "#0B7A4B", fontSize: 10, fontWeight: "800" },
    addPlugBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
    addPlugBtnText: { color: colors.onPrimary, fontSize: 13, fontWeight: "800" },
    emptyPlugged: { backgroundColor: "#FAF8F0", borderRadius: 12, padding: 12 },
    emptyPluggedText: { color: colors.textSecondary, fontSize: 12, textAlign: "center" },
    pluggedItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FAF8F0", borderWidth: 1, borderColor: "#D5CCA8", borderRadius: 12, padding: 10 },
    pluggedImg: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: "#D5CCA8" },
    pluggedImgFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#EFE9D2" },
    pluggedItemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    pluggedName: { color: colors.text, fontSize: 12, fontWeight: "800", flex: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 10, fontWeight: "800" },
    pluggedWatts: { color: "#0B7A4B", fontSize: 11, fontWeight: "700", marginTop: 2 },
    pluggedMeta: { color: colors.textSecondary, fontSize: 10, marginTop: 1 },
    unplugBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#E5484D", backgroundColor: "#FFFFFF", minHeight: 36, justifyContent: "center" },
    unplugBtnText: { color: "#E5484D", fontSize: 11, fontWeight: "800" },

    guideSection: { gap: 8 },
    filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
    filterChipActive: { backgroundColor: "#0B7A4B", borderColor: "#0B7A4B" },
    filterChipInactive: { backgroundColor: "#FFFFFF", borderColor: "#0B7A4B" },
    filterChipText: { fontSize: 11, fontWeight: "800" },
    filterChipTextActive: { color: "#FFFFFF" },
    filterChipTextInactive: { color: colors.text },
    guideItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FFFFFF", borderWidth: 2, borderRadius: 16, padding: 10 },
    guideImg: { width: 44, height: 44, borderRadius: 12 },
    guideMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  });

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
  TextInput,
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
  BATTERY_CAPACITY_WH,
  BATTERY_RESERVE_WH,
} from "@/constants/battery";
import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";
import { resolveElectronicsPhotoUrl } from "@/services/electronicsPhotoService";
import { useScreenPadding } from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { useMonitoringContext } from "@/context/MonitoringContext";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { fetchSelectedElectronics } from "@/services/electronicsService";
import {
  ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
} from "@/services/electronicsEvents";
import { evaluateSelection } from "@/services/recommendationSelection";
import { getSystemFlowMetrics } from "@/services/systemFlow";
import { formatHours } from "@/utils/formatHours";
import { formatWatts, formatWh, roundWatts } from "@/utils/formatWatts";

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
type RunVerdict = "safe" | "caution" | "blocked" | "invalid";

type RunAnalysis = {
  watts: number;
  verdict: RunVerdict;
  reason: string;
  remainingWh: number;
  runtimeLabel: string;
};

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

function AdvisoryImage({
  item,
  style,
}: {
  item: {
    id: string;
    source?: "catalog" | "custom" | string;
    catalogKey?: string | null;
    imageUrl?: string | null;
  };
  style: any;
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  // Signed URL tagged with the raw value it belongs to, so switching
  // items derives `resolvedUri` back to null without an effect reset.
  const [resolved, setResolved] = useState<{
    raw: string;
    url: string | null;
  } | null>(null);

  const raw = item.imageUrl ?? null;
  const needsResolve = !!raw && item.source !== "catalog";

  useEffect(() => {
    if (!needsResolve || raw === null) return;

    const target = raw;
    let cancelled = false;
    void resolveElectronicsPhotoUrl(target).then((url) => {
      if (!cancelled) setResolved({ raw: target, url });
    });

    return () => {
      cancelled = true;
    };
  }, [item.source, needsResolve, raw]);

  const resolvedUri =
    needsResolve && resolved?.raw === raw ? resolved.url : null;

  const fallback = CATALOG_IMAGES["default"];
  const base = imageSourceFor(item);
  const source =
    failedUri && failedUri === (resolvedUri ?? item.imageUrl ?? "")
      ? fallback
      : resolvedUri
        ? { uri: resolvedUri }
        : base;

  return (
    <Image
      source={source}
      style={style}
      resizeMode="contain"
      onError={() => setFailedUri(resolvedUri ?? item.imageUrl ?? "failed")}
      accessibilityIgnoresInvertColors
    />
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

const MAX_ANALYZE_WATTS = 720;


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
  const [wattsInput, setWattsInput] = useState("");
  const [analysis, setAnalysis] = useState<RunAnalysis | null>(null);
  const renderedReloadSequenceRef = useRef(0);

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
    const requestId = ++renderedReloadSequenceRef.current;
    try {
      const items = await fetchSelectedElectronics();
      const mapped: SelectedElectronics[] = items.map((item) => ({
        id: item.id,
        name: item.name,
        watts: roundWatts(item.watts),
        area: item.area ?? "—",
        imageUrl: item.imageUrl ?? null,
        source: item.source,
        appId: item.appId ?? null,
        catalogKey: item.source === "catalog" ? item.id : null,
      }));

      if (requestId === renderedReloadSequenceRef.current) {
        setSelectedElectronics(mapped);
      }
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load on mount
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
  // Time Left mirrors the Battery Bank card: the firmware's own
  // estimated time remaining (measured battery-side drain), verbatim.
  // No plugged electronics keeps the "No load" state; offline/cutoff
  // or a missing firmware value shows the em dash.
  const batteryTimeRemaining = monitoring?.time_remaining?.trim() ?? "";
  const sharedHours =
    !isOnline || flowMetrics.cutoff
      ? "—"
      : selectedElectronics.length === 0
        ? "No load"
        : batteryTimeRemaining || "—";

  // Runtime shown in the UI uses measured load only; the
  // idle value stays inside capacity/safety math only.
  const runtimeForAddedWatts = useCallback(
    (watts: number): string => {
      if (!isOnline || flowMetrics.cutoff) return "—";
      const netDrainW = Math.max(0, totalLoadW + watts - solarW);
      if (netDrainW === 0) return "Charging!";
      return formatHours(usableWh / netDrainW);
    },
    [isOnline, flowMetrics.cutoff, totalLoadW, solarW, usableWh],
  );

  const handleAnalyze = useCallback(() => {
    const raw = Number(wattsInput);
    const watts = roundWatts(raw);

    if (!Number.isFinite(raw) || watts < 1 || watts > MAX_ANALYZE_WATTS) {
      setAnalysis({
        watts: 0,
        verdict: "invalid",
        reason: `Enter watts (1–${MAX_ANALYZE_WATTS}).`,
        remainingWh: usableWh,
        runtimeLabel: "—",
      });
      return;
    }

    const evaluation = evaluateSelection(
      recommendationBattery,
      [
        {
          id: "preview",
          name: "Electronics",
          watts: String(watts),
          area: "—",
          imageKey: null,
          imageUrl: null,
        },
      ],
      {
        deviceOnline: deviceOnline ?? false,
        readingFresh: dbReadingFresh,
        alternativesLimit: 0,
      },
    );

    let verdict: RunVerdict;
    let reason: string;

    if (!isOnline) {
      verdict = "blocked";
      reason = "Device is offline — cannot check the load.";
    } else if (flowMetrics.cutoff) {
      verdict = "blocked";
      reason = `Battery hit the 20% protected reserve (${BATTERY_RESERVE_WH} Wh). Recharge first.`;
    } else if (evaluation.verdict === "notRecommended") {
      verdict = "blocked";
      reason = evaluation.reasons?.[0] ?? "This load is not advisable right now.";
    } else if (evaluation.verdict === "care") {
      verdict = "caution";
      reason = evaluation.reasons?.[0] ?? "Use with care — battery is limited.";
    } else {
      verdict = "safe";
      reason = evaluation.reasons?.[0] ?? "Safe to use.";
    }

    setAnalysis({
      watts,
      verdict,
      reason,
      remainingWh:
        typeof evaluation.usableRemainingWh === "number" &&
        Number.isFinite(evaluation.usableRemainingWh)
          ? evaluation.usableRemainingWh
          : usableWh,
      runtimeLabel: runtimeForAddedWatts(watts),
    });
  }, [
    wattsInput,
    usableWh,
    recommendationBattery,
    deviceOnline,
    dbReadingFresh,
    isOnline,
    flowMetrics.cutoff,
    runtimeForAddedWatts,
  ]);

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

  const runVerdictMeta =
    analysis == null
      ? null
      : analysis.verdict === "invalid"
        ? null
        : analysis.verdict === "safe"
          ? SAFE_META
          : analysis.verdict === "caution"
            ? CAUTION_META
            : BLOCKED_META;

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
          try {
            await Promise.allSettled([
              refreshMonitoring(),
              loadSelectedElectronics(),
            ]);
          } finally {
            setElectronicsRefreshing(false);
          }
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

        {/* 1. WHAT CAN I RUN NOW? (interactive check) */}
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
                {!isOnline ? "Offline" : flowMetrics.cutoff ? "20% Cutoff" : `Cap: ${formatWatts(flowMetrics.safeMaxW)}`}
              </AppText>
            </View>
          </View>
          <AppText style={styles.recBody}>
            {!isOnline
              ? "Device is offline. Showing last known data."
              : flowMetrics.cutoff
                ? `Battery hit 20% protected reserve (${BATTERY_RESERVE_WH} Wh). Recharge before running any electronics!`
                : `Remaining capacity: ${formatWatts(flowMetrics.headroomW)} (Advisory: ≤${formatWatts(flowMetrics.advisoryW)}).`}
          </AppText>

          <View style={styles.analyzeRow}>
            <TextInput
              style={styles.analyzeInput}
              value={wattsInput}
              onChangeText={(text) => setWattsInput(text.replace(/[^\d]/g, "").slice(0, 4))}
              keyboardType="numeric"
              placeholder="Watts (W)"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Watts to check"
            />
            <Pressable
              onPress={handleAnalyze}
              style={styles.analyzeBtn}
              accessibilityRole="button"
              accessibilityLabel="Check watts"
            >
              <AppText style={styles.analyzeBtnText}>Check</AppText>
            </Pressable>
          </View>

          {analysis ? (
            <View style={styles.analysisBox}>
              {runVerdictMeta ? (
                <View style={[styles.analysisVerdict, { backgroundColor: runVerdictMeta.bg }]}>
                  <AppText style={[styles.analysisVerdictText, { color: runVerdictMeta.text }]}>
                    {analysis.verdict === "safe" ? "✓ SAFE" : analysis.verdict === "caution" ? "! CAUTION" : "✕ BLOCKED"}
                    {analysis.watts > 0 ? ` · ${formatWatts(analysis.watts)}` : ""}
                  </AppText>
                </View>
              ) : null}
              <AppText style={styles.analysisLine}>
                {`Battery remaining: ${formatWh(analysis.remainingWh)}`}
              </AppText>
              {analysis.verdict !== "invalid" ? (
                <AppText style={styles.analysisLine}>
                  {`If plugged: ~${analysis.runtimeLabel}`}
                </AppText>
              ) : null}
              <AppText style={styles.analysisReason}>{analysis.reason}</AppText>
            </View>
          ) : null}

          {isOnline && !flowMetrics.cutoff && safePicks.length > 0 ? (
            <View style={styles.safePicksRow}>
              {safePicks.map((p) => (
                <View key={p.id} style={styles.safePickChip}>
                  <View style={styles.safePickInner}><Ionicons name="checkmark-circle-outline" size={12} color="#0B7A4B" /><AppText style={styles.safePickText}>{`${p.name} (${formatWatts(p.watts)})`}</AppText></View>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* 2. PLUGGED-IN SUMMARY */}
        <View style={styles.summaryCard}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="flash-outline" size={14} color={colors.text} />
            <AppText style={styles.sectionTitle}>Plugged-In Summary</AppText>
          </View>

          <View style={styles.summaryGrid}>
            <View style={styles.summaryCell}>
              <AppText style={styles.summaryLabel}>🔋 Battery</AppText>
              <AppText style={styles.summaryValue}>{isOnline ? formatWh(usableWh) : "-"}</AppText>
              <AppText style={styles.summarySub}>{isOnline ? `of ${formatWh(BATTERY_CAPACITY_WH)} bank` : "offline"}</AppText>
            </View>
            <View style={styles.summaryCell}>
              <AppText style={styles.summaryLabel}>⏱ Time Left (all)</AppText>
              <AppText style={styles.summaryValue}>{sharedHours}</AppText>
              <AppText style={styles.summarySub}>{isOnline ? "with current load" : "offline"}</AppText>
            </View>
            <View style={styles.summaryCell}>
              <AppText style={styles.summaryLabel}>⚡ Consumption</AppText>
              <AppText style={styles.summaryValue}>{isOnline ? formatWatts(totalLoadW) : "-"}</AppText>
              <AppText style={styles.summarySub}>{isOnline ? "live outlet reading" : "offline"}</AppText>
            </View>
            <View style={styles.summaryCell}>
              <AppText style={styles.summaryLabel}>🔌 Electronics</AppText>
              <AppText style={styles.summaryValue}>{`${selectedElectronics.length} plugged`}</AppText>
              <AppText style={styles.summarySub}>tracked</AppText>
            </View>
          </View>
        </View>

        {/* 3. ELECTRONICS ADVISORY GUIDE */}
        <View style={styles.guideSection}>
          <AppText style={styles.sectionTitle}>Electronics Advisory Guide</AppText>

          {selectedElectronics.length === 0 ? (
            <View style={styles.emptyPlugged}>
              <AppText style={styles.emptyPluggedIcon}>🔌</AppText>
              <AppText style={styles.emptyPluggedTitle}>No electronics plugged in</AppText>
              <AppText style={styles.emptyPluggedText}>
                {!isOnline
                  ? "Device is offline. Plugged electronics reappear when the outlet is back online."
                  : flowMetrics.cutoff
                    ? "Locked at 20% SoC — recharge required."
                    : "Plug in a device. When the outlet reads a stable load of at least 1 W, the registration panel opens."}
              </AppText>
            </View>
          ) : (
            <>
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
                  return (
                    <View
                      key={`guide-${item.id}`}
                      style={[styles.guideItem, { borderColor: meta.border }]}
                    >
                      <AdvisoryImage item={item} style={styles.guideImg} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.pluggedItemTop}>
                          <AppText style={styles.pluggedName} numberOfLines={1}>{item.name}</AppText>
                          <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                            <AppText style={[styles.statusBadgeText, { color: meta.text }]}>{meta.label}</AppText>
                          </View>
                        </View>
                        <AppText style={styles.guideMeta}>
                          <AppText style={{ fontWeight: "800" }}>{`Detected ${formatWatts(item.watts)}`}</AppText>
                          {` • ~${sharedHours} remaining`}
                        </AppText>
                        <AppText style={styles.guideMeta}>
                          {status === "advisable" ? "Safe to use" : status === "care" ? "Use with care" : "Not advisable now"}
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
            </>
          )}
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

    analyzeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
    analyzeInput: { flex: 1, minWidth: 0, backgroundColor: "#FFFFFF", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, color: "#111111" },
    analyzeBtn: { backgroundColor: colors.elevated, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
    analyzeBtnText: { color: "#0B7A4B", fontSize: 12, fontWeight: "800" },
    analysisBox: { backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 12, padding: 10, gap: 3 },
    analysisVerdict: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 2 },
    analysisVerdictText: { fontSize: 12, fontWeight: "800" },
    analysisLine: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
    analysisReason: { color: "rgba(255,255,255,0.95)", fontSize: 12, lineHeight: 17 },

    summaryCard: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary, borderRadius: 16, padding: 14, gap: 10 },
    sectionTitle: { color: colors.text, fontSize: 13, fontWeight: "800", flexShrink: 1 },
    sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 },
    summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    summaryCell: { flexBasis: "47%", flexGrow: 1, minWidth: 0, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.dashboard.gridBorder, borderRadius: 12, padding: 10, gap: 1 },
    summaryLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
    summaryValue: { color: colors.text, fontSize: 15, fontWeight: "800" },
    summarySub: { color: colors.textSecondary, fontSize: 11 },

    emptyPlugged: { backgroundColor: colors.elevated, borderRadius: 12, padding: 16, alignItems: "center", gap: 4 },
    emptyPluggedIcon: { fontSize: 22 },
    emptyPluggedTitle: { color: colors.text, fontSize: 13, fontWeight: "800", textAlign: "center" },
    emptyPluggedText: { color: colors.textSecondary, fontSize: 12, textAlign: "center", lineHeight: 18 },
    pluggedImgFallback: { alignItems: "center", justifyContent: "center", backgroundColor: colors.selectedWash },
    pluggedItemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
    pluggedName: { color: colors.text, fontSize: 12, fontWeight: "800", flex: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusBadgeText: { fontSize: 12, fontWeight: "800" },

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

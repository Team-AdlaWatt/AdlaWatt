import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { useTranslation } from "react-i18next";

import AnalyticsCard from "@/components/AnalyticsCard";
import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import BatteryActivityDonut from "@/components/charts/BatteryActivityDonut";
import PeakWattLineChart from "@/components/charts/PeakWattLineChart";
import SegmentedRange from "@/components/charts/SegmentedRange";
import { ScrollVisibilityProvider, createScrollVisibility } from "@/components/LazyMount";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import AppText from "@/components/ui/AppText";
import Copyright from "@/components/ui/Copyright";
import type { SavedReport } from "@/components/ui/ReportSavedModal";
import { useScreenPadding } from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import {
  buildAnalyticsCardData,
  downloadCsvOnWeb,
  downloadPdfOnWeb,
  filterMonitoringHistoryByRange,
  filterReportSectionsByScope,
  formatNumber,
  generateAdlaWattCsv,
  generateAdlaWattPdf,
  loadAnalyticsData,
  prepareReportData,
  type AnalyticsRange,
  type ChartFrequency,
  type MonitoringHistoryRow,
  type ReportFrequency,
  type ReportScope,
  type ReportType,
} from "@/services/analyticsService";
import {
  fetchAnalyticsPeakSeries,
  type AnalyticsPeakPoint,
} from "@/services/analyticsPeakService";
import type { ReportFile } from "@/services/reportPrint";

/* ============================================================
   TYPES
   ============================================================ */

type ReportExportStatus = {
  kind: "info" | "error" | "success";
  message: string;
} | null;

type ReportExportResult = SavedReport | null;

type AnalyticsViewKey = "solar" | "load" | "activity";

type AnalyticsView = {
  frequency: ChartFrequency;
  range: AnalyticsRange;
};

type AnalyticsViews = Record<AnalyticsViewKey, AnalyticsView>;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function createFrequencyRange(frequency: ChartFrequency, anchor: Date): AnalyticsRange {
  const end = new Date(anchor);
  const start = new Date(anchor);

  if (frequency === "Daily") start.setDate(end.getDate() - 1);
  else if (frequency === "Weekly") start.setDate(end.getDate() - 7);
  else if (frequency === "Monthly") start.setMonth(end.getMonth() - 1);
  else start.setFullYear(end.getFullYear() - 1);

  return { start, end };
}

// Min->max `recorded_at` actually present in `monitoring_history`
// (valid timestamps only); empty -> now..now. Not Jan-1->now.
function rangeFromAvailable(
  rows: MonitoringHistoryRow[],
): AnalyticsRange {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (const row of rows) {
    const t = new Date(row.recorded_at).getTime();
    if (!Number.isFinite(t)) continue;
    if (t < min) min = t;
    if (t > max) max = t;
  }

  if (min === Number.POSITIVE_INFINITY) {
    const now = new Date();
    return { start: now, end: now };
  }

  return {
    start: startOfDay(new Date(min)),
    end: new Date(max),
  };
}

function createAnalyticsViews(anchor = new Date()): AnalyticsViews {
  const make = (frequency: ChartFrequency): AnalyticsView => ({
    frequency,
    range: createFrequencyRange(frequency, anchor),
  });
  return {
    solar: make("Daily"),
    load: make("Daily"),
    activity: make("Daily"),
  };
}

// W charts scale to the highest observed value (no fixed ceiling).

const QUICK_NAV_SCROLL_BOTTOM_MS = 650;
const QUICK_NAV_CATCH_UP_MS = 420;
const QUICK_NAV_BOTTOM_PIN_MS = 900;

// Prototype palette (exact)
const SOLAR = "#0B7A4B";
const LOAD = "#EA580C";

/* ============================================================
   PEAK CHART STATE (Solar Yield / Load Consumption)

   Each card loads its own series from the
   `get_analytics_peak_series` RPC (grouped in Supabase),
   keyed by that card's Daily/Weekly/Monthly/Yearly toggle.
   `refreshNonce` bumps re-fetch both cards (pull-to-refresh
   and the error-state Retry button).
   ============================================================ */

type PeakCardState = {
  status: "loading" | "error" | "ready";
  points: AnalyticsPeakPoint[];
  message?: string;
};

// The fetched result is tagged with the `frequency#refreshNonce` key it
// belongs to. "Loading" is then derived during render (result for this
// key not here yet) instead of written synchronously from the effect.
type PeakCardResult = {
  key: string;
  status: "error" | "ready";
  points: AnalyticsPeakPoint[];
  message?: string;
};

function useAnalyticsPeakCard(
  frequency: ChartFrequency,
  refreshNonce: number,
): PeakCardState {
  const key = `${frequency}#${refreshNonce}`;
  const [result, setResult] = useState<PeakCardResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchAnalyticsPeakSeries(frequency).then((fetched) => {
      if (cancelled) return;
      if (fetched.status === "ok") {
        setResult({ key, status: "ready", points: fetched.points });
      } else {
        setResult({
          key,
          status: "error",
          points: [],
          message: fetched.message,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [frequency, key]);

  if (result === null || result.key !== key) {
    // A refresh keeps the last series on screen while it reloads.
    return { status: "loading", points: result?.points ?? [] };
  }

  return {
    status: result.status,
    points: result.points,
    message: result.message,
  };
}

/* ============================================================
   SCREEN
   ============================================================ */

export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const screenPadding = useScreenPadding();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToTop = useScrollToTopController(scrollRef);

  const [scrollVisibility] = useState(() => createScrollVisibility());
  const scrollYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const bottomPinUntilRef = useRef(0);
  const [scrollOffset] = useState(() => new Animated.Value(0));

  const params = useLocalSearchParams<{ focus?: string | string[] }>();
  const focusParam = Array.isArray(params.focus) ? params.focus[0] : params.focus;
  const focusParamHandledRef = useRef(false);

  const [monitoringHistory, setMonitoringHistory] = useState<MonitoringHistoryRow[]>([]);

  const [reportRange, setReportRange] = useState<AnalyticsRange>(() => ({
    start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    end: new Date(),
  }));
  const [reportFrequency, setReportFrequency] = useState<ReportFrequency>("Daily");

  const [exportingReport, setExportingReport] = useState<ReportType | null>(null);
  const [exportingScope, setExportingScope] = useState<ReportScope>("all");
  const [exportStatus, setExportStatus] = useState<ReportExportStatus>(null);
  const [exportResult, setExportResult] = useState<ReportExportResult>(null);
  const [exportFile, setExportFile] = useState<ReportFile | null>(null);
  const [exportSheetVisible, setExportSheetVisible] = useState(false);

  const analyticsRequestRef = useRef(0);
  const [views, setViews] = useState<AnalyticsViews>(createAnalyticsViews());
  const [peakRefreshNonce, setPeakRefreshNonce] = useState(0);
  const retryPeakCharts = useCallback(() => {
    setPeakRefreshNonce((n) => n + 1);
  }, []);

  // Solar Yield + Load Consumption peak charts come from the
  // Supabase RPC (grouped server-side), one toggle per card.
  const solarPeak = useAnalyticsPeakCard(views.solar.frequency, peakRefreshNonce);
  const loadPeak = useAnalyticsPeakCard(views.load.frequency, peakRefreshNonce);

  // Analytics-card axis span: min->max `recorded_at` actually
  // loaded from `monitoring_history`, NOT a synthetic fixed
  // window and NOT Jan-1->now. (Bounded by `reportRange` /
  // ANALYTICS_MAX_ROWS at `loadAnalyticsData`.) Per-card
  // `view.range` is preserved; gapless consecutive min->max is
  // built in `groupMonitoringHistoryForAnalytics`.
  const availableRange = useMemo(
    () => rangeFromAvailable(monitoringHistory),
    [monitoringHistory],
  );

  const solarData = useMemo(() => {
    const view = views.solar;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, availableRange);
    return buildAnalyticsCardData(rows, view.frequency, availableRange);
  }, [monitoringHistory, views.solar, availableRange]);

  const loadData = useMemo(() => {
    const view = views.load;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, availableRange);
    return buildAnalyticsCardData(rows, view.frequency, availableRange);
  }, [monitoringHistory, views.load, availableRange]);

  const activityData = useMemo(() => {
    const view = views.activity;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, availableRange);
    return buildAnalyticsCardData(rows, view.frequency, availableRange);
  }, [monitoringHistory, views.activity, availableRange]);

  // 3 analytics-card data is loaded ONCE from `monitoring_history`
  // for the CURRENT USER, INDEPENDENT of the Generate Overall
  // Report `reportRange`/`reportFrequency`. The Generate Report
  // card must NOT affect the 3 graphs. `reportRange` is only
  // applied at `generateReport` time (CSV/PDF). Full available
  // span; `ANALYTICS_MAX_ROWS` cap + paginated + timed fetch.
  const loadAnalytics = useCallback(async () => {
    const requestId = ++analyticsRequestRef.current;
    const { monitoringHistory: monitoringRows } = await loadAnalyticsData({
      start: new Date(0),
      end: new Date(),
    });
    if (requestId === analyticsRequestRef.current) {
      setMonitoringHistory(monitoringRows);
    }
  }, []);

  // Pull-to-refresh also re-fetches the two RPC peak charts. The nonce
  // bump lives here (not in `loadAnalytics`) so the mount effect only
  // loads history, and mount does not fetch each peak series twice.
  const refreshAll = useCallback(async () => {
    setPeakRefreshNonce((n) => n + 1);
    await loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const { refreshing, onRefresh } = usePullToRefresh(refreshAll);

  useEffect(() => {
    const scrollListenerId = scrollOffset.addListener(({ value }) => {
      scrollYRef.current = value;
      scrollRef.current?.scrollTo({ y: value, animated: false });
    });
    return () => {
      scrollOffset.removeListener(scrollListenerId);
    };
  }, [scrollOffset]);

  const maxScrollOffset = () => Math.max(0, contentHeightRef.current - viewportHeightRef.current);

  const scrollToBottom = ({ animated = true }: { animated?: boolean } = {}) => {
    if (!scrollRef.current) return;
    bottomPinUntilRef.current = Date.now() + QUICK_NAV_BOTTOM_PIN_MS;
    const target = maxScrollOffset();
    if (!animated) {
      scrollOffset.setValue(target);
      return;
    }
    Animated.timing(scrollOffset, {
      toValue: target,
      duration: QUICK_NAV_SCROLL_BOTTOM_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) scrollOffset.setValue(maxScrollOffset());
    });
  };

  const applyFocusParam = () => {
    if (
      focusParam !== "report" ||
      focusParamHandledRef.current ||
      contentHeightRef.current <= 0 ||
      viewportHeightRef.current <= 0
    ) {
      return;
    }
    focusParamHandledRef.current = true;
    scrollToBottom({ animated: false });
  };

  const handleContentSizeChange = (_width: number, height: number) => {
    contentHeightRef.current = height;
    applyFocusParam();
    if (Date.now() >= bottomPinUntilRef.current) return;
    const target = maxScrollOffset();
    if (target <= scrollYRef.current + 1) return;
    Animated.timing(scrollOffset, {
      toValue: target,
      duration: QUICK_NAV_CATCH_UP_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    viewportHeightRef.current = event.nativeEvent.layout.height;
    applyFocusParam();
  };

  const handleScrollBeginDrag = () => {
    bottomPinUntilRef.current = 0;
  };

  const openReportDirectly = useCallback(async (file: ReportFile) => {
    if (Platform.OS === "android") {
      const { openReportWithSystemApp } = await import("@/services/reportOpen");
      await openReportWithSystemApp(file);
      return;
    }
    if (Platform.OS === "web") return;
    const { openReportPdfFile } = await import("@/services/reportPrint");
    await openReportPdfFile(file);
  }, []);

  const generateReport = useCallback(
    async (reportType: ReportType, reportScope: ReportScope = "all") => {
      if (exportingReport !== null) return;

      const reportHistory = filterMonitoringHistoryByRange(monitoringHistory, reportRange);
      if (reportHistory.length === 0) {
        setExportStatus({
          kind: "info",
          message: "No historical analytics data is available for the selected date range.",
        });
        return;
      }

      const scopeLabels: Record<ReportScope, string> = {
        all: "All",
        solar: "Solar",
        load: "Load",
        activity: "Battery Activity",
      };
      const scopeLabel = scopeLabels[reportScope];
      setExportStatus({ kind: "info", message: `Preparing ${scopeLabel} ${reportType} report…` });

      const reportData = filterReportSectionsByScope(
        prepareReportData(reportHistory, reportFrequency, reportRange),
        reportScope,
      );

      // Exporting state for BOTH web + native: drives button
      // disabled + busy + "Generating CSV/PDF…" message.
      setExportingReport(reportType);
      setExportingScope(reportScope);

      if (Platform.OS === "web") {
        try {
          if (reportType === "CSV") {
            const csv = generateAdlaWattCsv(reportData);
            const filename = `adlawatt_${reportScope}_${reportFrequency.toLowerCase()}_report_${new Date().toISOString().slice(0, 10)}.csv`;
            downloadCsvOnWeb(csv, filename);
            setExportStatus({ kind: "success", message: `${scopeLabel} CSV report downloaded.` });
            return;
          }
          const pdf = await generateAdlaWattPdf(reportData);
          const filename = `adlawatt_${reportScope}_${reportFrequency.toLowerCase()}_report_${new Date().toISOString().slice(0, 10)}.pdf`;
          downloadPdfOnWeb(pdf, filename);
          setExportStatus({ kind: "success", message: `${scopeLabel} PDF report downloaded.` });
          return;
        } catch {
          setExportStatus({ kind: "error", message: "The report could not be generated. Please try again." });
          return;
        } finally {
          setExportingReport(null);
        }
      }

      try {
        const { buildReportCsvFile, buildReportPdfFile } = await import("@/services/reportPrint");
        const reportFile =
          reportType === "CSV"
            ? await buildReportCsvFile(reportData)
            : await buildReportPdfFile(reportData);

        // No automatic handoff: generation stops at the saved
        // panel. Opening launches the system viewer and Share
        // opens the share sheet — both only when the user taps
        // them inside the panel.
        setExportFile(reportFile);
        setExportResult({
          filename: reportFile.filename,
          folderLabel: "Device storage",
          shareTitle: `${scopeLabel} ${reportType} Report`,
        });
        setExportSheetVisible(true);
        setExportStatus({ kind: "success", message: `${scopeLabel} ${reportType} report ready.` });
      } catch {
        setExportStatus({ kind: "error", message: "The report could not be generated. Please try again." });
      } finally {
        setExportingReport(null);
      }
    },
    [monitoringHistory, reportRange, reportFrequency, exportingReport],
  );

  const openExportedReport = useCallback(async () => {
    if (!exportFile) return;
    await openReportDirectly(exportFile);
  }, [exportFile, openReportDirectly]);

  // "Share file" inside the saved panel. The system share sheet
  // appears only here, on tap; closing it returns to the panel
  // (still visible behind the sheet), so Open/Done stay live.
  const shareExportedReport = useCallback(async () => {
    if (!exportFile) return;

    try {
      const Sharing = await import("expo-sharing");
      const shareAsync =
        (Sharing as any).shareAsync ??
        (Sharing as any).default?.shareAsync;

      if (shareAsync) {
        await shareAsync(exportFile.uri, {
          dialogTitle:
            exportResult?.shareTitle ?? exportFile.filename,
        });
      }
    } catch {
      setExportStatus({
        kind: "error",
        message: "The report could not be shared. Please try again.",
      });
    }
  }, [exportFile, exportResult]);

  const updateViewFrequency = useCallback((key: AnalyticsViewKey, next: ChartFrequency) => {
    setViews((current) => ({
      ...current,
      [key]: { ...current[key], frequency: next },
    }));
  }, []);

  // Track whether the user manually picked From/To dates.
  // If NOT manually edited, the Daily/Weekly/Monthly/Yearly
  // toggle auto-fills the From + To range; manual picks are
  // preserved.
  const userEditedRangeRef = useRef(false);

  // Latest `recorded_at` in `monitoring_history`, else now.
  const latestRecordedAt = useCallback((): Date => {
    let max = Number.NEGATIVE_INFINITY;
    for (const row of monitoringHistory) {
      const t = new Date(row.recorded_at).getTime();
      if (Number.isFinite(t) && t > max) max = t;
    }
    return Number.isFinite(max) ? new Date(max) : new Date();
  }, [monitoringHistory]);

  const handleFromDateChange = useCallback((date: Date) => {
    const start = startOfDay(date);
    userEditedRangeRef.current = true;   // manual From edit
    setReportRange((prev) => ({
      start,
      end: start.getTime() > startOfDay(prev.end).getTime() ? start : prev.end,
    }));
  }, []);

  const handleToDateChange = useCallback((date: Date) => {
    const end = startOfDay(date);
    userEditedRangeRef.current = true;   // manual To edit
    setReportRange((prev) => ({
      start: end.getTime() < startOfDay(prev.start).getTime() ? end : prev.start,
      end,
    }));
  }, []);

  // Daily/Weekly/Monthly/Yearly toggle = time range of data
  // to generate. If the user did NOT input manual dates,
  // recompute From + To from the toggle. `createFrequencyRange`
  // (Daily -1d / Weekly -7d / Monthly -1mo / Yearly -1yr,
  // inclusive end). `onFrequencyChange`. CSV/PDF follow.
  const handleFrequencyChange = useCallback((next: ReportFrequency) => {
    setReportFrequency(next);
    if (userEditedRangeRef.current) return;   // don't override manual From/To
    setReportRange(createFrequencyRange(next, latestRecordedAt()));
  }, [latestRecordedAt]);

  /* ---------------- PROTOTYPE CARD DATA ---------------- */

  const solarMetrics = useMemo(() => {
    const pts = solarData.solar;
    const collected = pts.reduce((s, p) => s + (p.energyWh || 0), 0);
    const peakPV = pts.reduce((m, p) => Math.max(m, p.peakW || 0), 0);
    const peakSun = pts.reduce((m, p) => Math.max(m, p.peakHours || 0), 0);
    return {
      collected: pts.length ? `${formatNumber(collected)} Wh` : "—",
      peakPV: pts.length ? `${formatNumber(peakPV)} W` : "—",
      peakSun: pts.length ? `${formatNumber(peakSun)} h` : "—",
    };
  }, [solarData.solar]);

  const loadMetrics = useMemo(() => {
    const pts = loadData.load;
    const consumed = pts.reduce((s, p) => s + (p.energyWh || 0), 0);
    const avg = pts.length ? pts.reduce((s, p) => s + (p.avgW || 0), 0) / pts.length : 0;
    const peak = pts.reduce((m, p) => Math.max(m, p.peakW || 0), 0);
    return {
      consumed: pts.length ? `${formatNumber(consumed)} Wh` : "—",
      average: pts.length ? `${formatNumber(avg)} W` : "—",
      peakLoad: pts.length ? `${formatNumber(peak)} W` : "—",
    };
  }, [loadData.load]);

  const activityMetrics = useMemo(() => {
    const slices = activityData.activity;
    const total = slices.reduce((s, sl) => s + (Number.isFinite(sl.value) ? sl.value : 0), 0);
    const pct = (key: string) => {
      if (total <= 0) return "—";
      const v = slices.find((s) => s.key === key)?.value ?? 0;
      return `${Math.round((v / total) * 100)}%`;
    };
    return {
      charging: pct("charging"),
      discharging: pct("discharging"),
      passThrough: pct("pass-through"),
      idle: pct("idle"),
    };
  }, [activityData.activity]);

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      <NavBar />

      <PullRefreshScroll
        scrollRef={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[styles.content, { paddingHorizontal: screenPadding }]}
        showsVerticalScrollIndicator={false}
        onScroll={scrollToTop.reportScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onLayout={handleViewportLayout}
        onContentSizeChange={handleContentSizeChange}
        refreshing={refreshing}
        onRefresh={onRefresh}
        refreshLabel={t("dashboard.common.pullToRefresh")}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        <ScrollVisibilityProvider visibility={scrollVisibility}>
          <ScreenHeaderCard
            title={t("dashboard.analytics.title")}
            subtitle={t("dashboard.analytics.subtitle")}
          />

          {/* Overall report — old Generate Report card + dashboard shell */}
          <AnalyticsCard
            frequency={reportFrequency}
            onFrequencyChange={handleFrequencyChange}
            range={reportRange}
            onFromDateChange={handleFromDateChange}
            onToDateChange={handleToDateChange}
            generateReport={generateReport}
            exporting={exportingReport !== null}
            exportingType={exportingReport}
            exportingScope={exportingScope}
            status={exportStatus}
            exportResult={exportResult}
            exportSheetVisible={exportSheetVisible}
            onOpenExportedReport={() => void openExportedReport()}
            onShareExportedReport={() => void shareExportedReport()}
            onDismissExportResult={() => setExportSheetVisible(false)}
          />

          {/* 1. SOLAR YIELD (PV ENERGY) */}
          <AnalyticsPrototypeCard icon="sunny-outline" title="Solar Yield (PV Energy)">
            <SegmentedRange cardKey="solar" value={views.solar.frequency} onChange={(n) => updateViewFrequency("solar", n)} />
            <View style={styles.metricGrid3}>
              <MetricTile label="Solar Yield" value={solarMetrics.collected} />
              <MetricTile label="Peak PV" value={solarMetrics.peakPV} />
              <MetricTile label="Peak Sun" value={solarMetrics.peakSun} />
            </View>
            <PeakWattLineChart
              seriesKey={`solar-${views.solar.frequency}`}
              points={solarPeak.points.map((p) => ({
                label: p.label,
                value: p.solarPeakW,
              }))}
              color={SOLAR}
              legendLabel={`Solar PV Output (${views.solar.frequency} • W)`}
              status={solarPeak.status}
              errorMessage={solarPeak.message}
              onRetry={retryPeakCharts}
            />
          </AnalyticsPrototypeCard>

          {/* 2. LOAD CONSUMPTION */}
          <AnalyticsPrototypeCard icon="bulb-outline" title="Load Consumption">
            <SegmentedRange cardKey="load" value={views.load.frequency} onChange={(n) => updateViewFrequency("load", n)} />
            <View style={styles.metricGrid3}>
              <MetricTile label="Consumed" value={loadMetrics.consumed} />
              <MetricTile label="Average" value={loadMetrics.average} />
              <MetricTile label="Peak Load" value={loadMetrics.peakLoad} />
            </View>
            <PeakWattLineChart
              seriesKey={`load-${views.load.frequency}`}
              points={loadPeak.points.map((p) => ({
                label: p.label,
                value: p.loadPeakW,
              }))}
              color={LOAD}
              legendLabel={`Load Demand (${views.load.frequency} • W)`}
              status={loadPeak.status}
              errorMessage={loadPeak.message}
              onRetry={retryPeakCharts}
            />
          </AnalyticsPrototypeCard>

          {/* 3. BATTERY ACTIVITY (SOC STATES) */}
          <AnalyticsPrototypeCard icon="battery-half-outline" title="Battery Activity (SoC States)">
            <SegmentedRange cardKey="battery" value={views.activity.frequency} onChange={(n) => updateViewFrequency("activity", n)} />
            <View style={styles.metricGrid4}>
              <MetricTile label="Charging" value={activityMetrics.charging} />
              <MetricTile label="Discharging" value={activityMetrics.discharging} />
              <MetricTile label="Pass-Through" value={activityMetrics.passThrough} />
              <MetricTile label="Idle" value={activityMetrics.idle} />
            </View>
            <BatteryActivityDonut slices={activityData.activity} />
          </AnalyticsPrototypeCard>

          <Copyright />
        </ScrollVisibilityProvider>
      </PullRefreshScroll>
    </ScreenContainer2>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  const colors = useAppColors();
  return (
    <View style={metricTileStyles.tile}>
      <AppText style={[metricTileStyles.label, { color: colors.textSecondary }]} numberOfLines={1}>{label}</AppText>
      <AppText style={[metricTileStyles.value, { color: colors.text }]} numberOfLines={1}>{value}</AppText>
    </View>
  );
}

const metricTileStyles = StyleSheet.create({
  tile: { flex: 1, minWidth: 0, alignItems: "center" },
  label: { fontSize: 12 },
  value: { fontSize: 12, fontWeight: "800", marginTop: 2, fontVariant: ["tabular-nums"] },
});

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: { flex: 1, backgroundColor: colors.background },
    content: {
      paddingHorizontal: DashboardMedium.dashboard.horizontalPadding,
      paddingTop: DashboardMedium.dashboard.sectionSpacing,
      paddingBottom: 24,
    },
    metricGrid3: { flexDirection: "row", gap: 8 },
    metricGrid4: { flexDirection: "row", gap: 4 },
  });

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
  TextInput,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { useTranslation } from "react-i18next";

import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import BatteryActivityDonut from "@/components/charts/BatteryActivityDonut";
import ScaledAreaChart from "@/components/charts/ScaledAreaChart";
import { ScrollVisibilityProvider, createScrollVisibility } from "@/components/LazyMount";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import AppText from "@/components/ui/AppText";
import Copyright from "@/components/ui/Copyright";
import ReportSavedModal, { type SavedReport } from "@/components/ui/ReportSavedModal";
import { Control, useScreenPadding } from "@/constants/sizing";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { niceCeil } from "@/services/chartMath";
import {
  buildAnalyticsCardData,
  downloadCsvOnWeb,
  downloadPdfOnWeb,
  filterMonitoringHistoryByRange,
  filterReportSectionsByScope,
  generateAdlaWattCsv,
  generateAdlaWattPdf,
  loadAnalyticsData,
  prepareReportData,
  type AnalyticsRange,
  type ChartFrequency,
  type MonitoringHistoryRow,
  type ReportScope,
  type ReportType,
} from "@/services/analyticsService";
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

function createFrequencyRange(frequency: ChartFrequency, anchor: Date): AnalyticsRange {
  const end = new Date(anchor);
  const start = new Date(anchor);

  if (frequency === "Daily") start.setDate(end.getDate() - 1);
  else if (frequency === "Weekly") start.setDate(end.getDate() - 7);
  else if (frequency === "Monthly") start.setMonth(end.getMonth() - 1);
  else start.setFullYear(end.getFullYear() - 1);

  return { start, end };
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

const QUICK_NAV_SCROLL_BOTTOM_MS = 650;
const QUICK_NAV_CATCH_UP_MS = 420;
const QUICK_NAV_BOTTOM_PIN_MS = 900;

// Prototype palette (exact)
const SOLAR = "#0B7A4B";
const SOLAR_FILL = "rgba(11, 122, 75, 0.14)";
const LOAD = "#EA580C";
const LOAD_FILL = "rgba(234, 88, 12, 0.14)";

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

  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [reportRange, setReportRange] = useState<AnalyticsRange>(() => ({
    start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    end: new Date(),
  }));
  const [reportFrequency] = useState<ChartFrequency>("Daily");

  const [fetchStartMs, setFetchStartMs] = useState<number>(() => Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [fetchEndMs, setFetchEndMs] = useState<number>(() => Date.now());

  const [exportingReport, setExportingReport] = useState<ReportType | null>(null);
  const [exportingScope, setExportingScope] = useState<ReportScope>("all");
  const [exportStatus, setExportStatus] = useState<ReportExportStatus>(null);
  const [exportResult, setExportResult] = useState<ReportExportResult>(null);
  const [exportFile, setExportFile] = useState<ReportFile | null>(null);
  const [exportSheetVisible, setExportSheetVisible] = useState(false);

  const analyticsRequestRef = useRef(0);
  const [views] = useState<AnalyticsViews>(createAnalyticsViews());

  const solarData = useMemo(() => {
    const view = views.solar;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, view.range);
    return buildAnalyticsCardData(rows, view.frequency, view.range);
  }, [monitoringHistory, views.solar]);

  const loadData = useMemo(() => {
    const view = views.load;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, view.range);
    return buildAnalyticsCardData(rows, view.frequency, view.range);
  }, [monitoringHistory, views.load]);

  const activityData = useMemo(() => {
    const view = views.activity;
    const rows = filterMonitoringHistoryByRange(monitoringHistory, view.range);
    return buildAnalyticsCardData(rows, view.frequency, view.range);
  }, [monitoringHistory, views.activity]);

  const loadAnalytics = useCallback(async () => {
    const requestId = ++analyticsRequestRef.current;
    const { monitoringHistory: monitoringRows } = await loadAnalyticsData({
      start: new Date(fetchStartMs),
      end: new Date(fetchEndMs),
    });
    if (requestId === analyticsRequestRef.current) {
      setMonitoringHistory(monitoringRows);
    }
  }, [fetchStartMs, fetchEndMs]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const { refreshing, onRefresh } = usePullToRefresh(loadAnalytics);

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
        }
      }

      setExportingReport(reportType);
      setExportingScope(reportScope);
      try {
        const { buildReportCsvFile, buildReportPdfFile } = await import("@/services/reportPrint");
        const reportFile =
          reportType === "CSV"
            ? await buildReportCsvFile(reportData)
            : await buildReportPdfFile(reportData);

        let shared = false;
        try {
          const Sharing = await import("expo-sharing");
          const shareAsync = (Sharing as any).shareAsync ?? (Sharing as any).default?.shareAsync;
          if (shareAsync) {
            await shareAsync(reportFile.uri, { dialogTitle: `${scopeLabel} ${reportType} Report` });
            shared = true;
          }
        } catch {
          // fall back to direct open
        }

        if (!shared) {
          await openReportDirectly(reportFile);
        }

        setExportFile(reportFile);
        setExportResult({ filename: reportFile.filename, folderLabel: "Device storage" });
        setExportSheetVisible(true);
        setExportStatus({ kind: "success", message: `${scopeLabel} ${reportType} report ready.` });
      } catch {
        setExportStatus({ kind: "error", message: "The report could not be generated. Please try again." });
      } finally {
        setExportingReport(null);
      }
    },
    [monitoringHistory, reportRange, reportFrequency, exportingReport, openReportDirectly],
  );

  const openExportedReport = useCallback(async () => {
    if (!exportFile) return;
    await openReportDirectly(exportFile);
  }, [exportFile, openReportDirectly]);

  const handleFromDateChange = useCallback((text: string) => {
    setFromDate(text);
    const d = new Date(text);
    if (!Number.isNaN(d.getTime())) {
      setReportRange((prev) => ({ ...prev, start: d }));
      setFetchStartMs(d.getTime());
    }
  }, []);

  const handleToDateChange = useCallback((text: string) => {
    setToDate(text);
    const d = new Date(text);
    if (!Number.isNaN(d.getTime())) {
      setReportRange((prev) => ({ ...prev, end: d }));
      setFetchEndMs(d.getTime());
    }
  }, []);

  /* ---------------- PROTOTYPE CARD DATA ---------------- */

  const solarChart = useMemo(() => {
    const pts = solarData.solar;
    const values = pts.map((p) => p.solarInputW || 0);
    const labels = pts.map((p) => p.label);
    const maxScale = niceCeil(Math.max(1, ...values, 1));
    return { values, labels, maxScale };
  }, [solarData.solar]);

  const loadChart = useMemo(() => {
    const pts = loadData.load;
    const values = pts.map((p) => p.value || 0);
    const labels = pts.map((p) => p.label);
    const maxScale = niceCeil(Math.max(1, ...values, 1));
    return { values, labels, maxScale };
  }, [loadData.load]);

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

          {/* KEEP: Overall generate-report card */}
          <View style={styles.rangeCard}>
            <AppText variant="body" style={styles.rangeTitle}>📅 Overall Report Date Range</AppText>
            <View style={styles.rangeRow}>
              <TextInput
                style={[styles.dateInput, { color: colors.text, borderColor: colors.cardBorder, backgroundColor: colors.surface }]}
                value={fromDate}
                onChangeText={handleFromDateChange}
                placeholder="From (YYYY-MM-DD)"
                placeholderTextColor={colors.textSecondary}
              />
              <TextInput
                style={[styles.dateInput, { color: colors.text, borderColor: colors.cardBorder, backgroundColor: colors.surface }]}
                value={toDate}
                onChangeText={handleToDateChange}
                placeholder="To (YYYY-MM-DD)"
                placeholderTextColor={colors.textSecondary}
              />
            </View>
            <View style={styles.rangeActions}>
              <Pressable
                onPress={() => void generateReport("CSV", "all")}
                style={({ pressed }) => [styles.exportButton, styles.exportButtonCsv, pressed && styles.pressed, exportingReport !== null && styles.disabled]}
                disabled={exportingReport !== null}
                accessibilityRole="button"
                accessibilityLabel="Export all CSV"
              >
                <Ionicons name="download-outline" size={16} color={colors.onPrimary} />
                <AppText variant="caption" style={[styles.exportButtonText, { color: colors.onPrimary }]}>
                  {exportingReport === "CSV" && exportingScope === "all" ? "Preparing..." : "⬇ Export All (CSV)"}
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => void generateReport("PDF", "all")}
                style={({ pressed }) => [styles.exportButton, styles.exportButtonPdf, pressed && styles.pressed, exportingReport !== null && styles.disabled]}
                disabled={exportingReport !== null}
                accessibilityRole="button"
                accessibilityLabel="Export all PDF"
              >
                <Ionicons name="document-outline" size={16} color={colors.primary} />
                <AppText variant="caption" style={[styles.exportButtonText, { color: colors.primary }]}>
                  {exportingReport === "PDF" && exportingScope === "all" ? "Preparing..." : "🖨️ Print All (PDF)"}
                </AppText>
              </Pressable>
            </View>
            {exportStatus ? (
              <View style={[styles.statusRow, exportStatus.kind === "error" ? styles.statusError : exportStatus.kind === "success" ? styles.statusSuccess : styles.statusInfo]}>
                <AppText variant="caption" style={{ color: exportStatus.kind === "error" ? colors.error : exportStatus.kind === "success" ? colors.primary : colors.textSecondary }}>
                  {exportStatus.message}
                </AppText>
              </View>
            ) : null}
          </View>

          {/* 1. SOLAR YIELD (PV ENERGY) */}
          <AnalyticsPrototypeCard emoji="☀️" title="Solar Yield (PV Energy)">
            <ScaledAreaChart
              values={solarChart.values}
              labels={solarChart.labels}
              maxScale={solarChart.maxScale}
              strokeColor={SOLAR}
              fillColor={SOLAR_FILL}
              legendLabel={`Solar PV Output (${views.solar.frequency} • W)`}
            />
          </AnalyticsPrototypeCard>

          {/* 2. LOAD CONSUMPTION */}
          <AnalyticsPrototypeCard emoji="💡" title="Load Consumption">
            <ScaledAreaChart
              values={loadChart.values}
              labels={loadChart.labels}
              maxScale={loadChart.maxScale}
              strokeColor={LOAD}
              fillColor={LOAD_FILL}
              legendLabel={`Load Demand (${views.load.frequency} • W)`}
            />
          </AnalyticsPrototypeCard>

          {/* 3. BATTERY ACTIVITY (SOC STATES) */}
          <AnalyticsPrototypeCard emoji="🔋" title="Battery Activity (SoC States)">
            <BatteryActivityDonut slices={activityData.activity} />
          </AnalyticsPrototypeCard>

          <Copyright />
        </ScrollVisibilityProvider>
      </PullRefreshScroll>

      <ReportSavedModal
        visible={exportSheetVisible}
        result={exportResult}
        onOpen={() => void openExportedReport()}
        onClose={() => setExportSheetVisible(false)}
      />
    </ScreenContainer2>
  );
}

const analyticsDimensions = {
  horizontalPadding: 16,
  sectionSpacing: 18,
  headerRadius: 16,
  headerBorderWidth: 3,
  contentBottomPadding: 24,
};

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: { flex: 1, backgroundColor: colors.background },
    content: {
      paddingHorizontal: analyticsDimensions.horizontalPadding,
      paddingTop: analyticsDimensions.sectionSpacing,
      paddingBottom: analyticsDimensions.contentBottomPadding,
    },
    // KEEP: Overall generate-report card
    rangeCard: {
      backgroundColor: colors.glass.white,
      borderWidth: 2,
      borderColor: colors.cardBorder,
      borderRadius: 20,
      padding: 18,
      marginBottom: 18,
    },
    rangeTitle: { color: colors.text, fontWeight: "700", marginBottom: 12 },
    rangeRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
    dateInput: { flex: 1, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
    rangeActions: { flexDirection: "row", gap: 8 },
    exportButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 2, borderRadius: 12, minHeight: Control.button, paddingHorizontal: 10 },
    exportButtonCsv: { backgroundColor: colors.primary, borderColor: colors.primary },
    exportButtonPdf: { backgroundColor: colors.surface, borderColor: colors.primary },
    exportButtonText: { fontWeight: "700" },
    statusRow: { marginTop: 10, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
    statusInfo: { backgroundColor: colors.selectedWash, borderColor: colors.border },
    statusSuccess: { backgroundColor: colors.selectedWash, borderColor: colors.primary },
    statusError: { backgroundColor: colors.selectedWash, borderColor: colors.error },
    pressed: { opacity: 0.72 },
    disabled: { opacity: 0.55 },

  });

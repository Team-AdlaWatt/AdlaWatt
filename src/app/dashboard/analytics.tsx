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

import AnalyticsChartCard, {
  type AnalyticsChartCardProps,
} from "@/components/AnalyticsChartCard";
import BatteryActivityChart from "@/components/charts/BatteryActivityChart";
import LoadEnergyChart from "@/components/charts/LoadEnergyChart";
import SolarEnergyChart from "@/components/charts/SolarEnergyChart";
import LazyMount, {
  ScrollVisibilityProvider,
  createScrollVisibility,
} from "@/components/LazyMount";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import AppText from "@/components/ui/AppText";
import Copyright from "@/components/ui/Copyright";
import ReportSavedModal, {
  type SavedReport,
} from "@/components/ui/ReportSavedModal";
import { Control, useScreenPadding } from "@/constants/sizing";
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

function createFrequencyRange(
  frequency: ChartFrequency,
  anchor: Date,
): AnalyticsRange {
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

function LazyCard(props: AnalyticsChartCardProps) {
  return (
    <LazyMount estimatedHeight={320} style={{ marginBottom: 18 }}>
      <AnalyticsChartCard {...props} />
    </LazyMount>
  );
}

function MetricTile({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: AppColors;
}) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 90,
        backgroundColor: colors.glass.white,
        borderWidth: 1.5,
        borderColor: colors.cardBorder,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 10,
      }}
    >
      <AppText
        variant="caption"
        style={{ color: colors.textSecondary, fontSize: 11 }}
        numberOfLines={1}
      >
        {label}
      </AppText>
      <AppText
        variant="body"
        style={{ color: colors.text, fontWeight: "700", marginTop: 2 }}
        numberOfLines={1}
      >
        {value}
      </AppText>
    </View>
  );
}

function DataTable({
  headers,
  rows,
  colors,
}: {
  headers: string[];
  rows: (string | number)[][];
  colors: AppColors;
}) {
  return (
    <View
      style={{
        marginTop: 12,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        borderRadius: 12,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.selectedWash,
          borderBottomWidth: 1,
          borderBottomColor: colors.cardBorder,
        }}
      >
        {headers.map((h, i) => (
          <View
            key={`${h}-${i}`}
            style={{
              flex: 1,
              paddingHorizontal: 8,
              paddingVertical: 8,
            }}
          >
            <AppText
              variant="caption"
              style={{ color: colors.text, fontWeight: "700", fontSize: 11 }}
              numberOfLines={1}
            >
              {h}
            </AppText>
          </View>
        ))}
      </View>
      {rows.length === 0 ? (
        <View style={{ paddingHorizontal: 10, paddingVertical: 12 }}>
          <AppText
            variant="caption"
            style={{ color: colors.textSecondary }}
          >
            No data available for the selected range.
          </AppText>
        </View>
      ) : (
        rows.slice(0, 8).map((row, ri) => (
          <View
            key={`row-${ri}`}
            style={{
              flexDirection: "row",
              borderBottomWidth: ri < Math.min(rows.length, 8) - 1 ? 1 : 0,
              borderBottomColor: colors.cardBorder,
            }}
          >
            {row.map((cell, ci) => (
              <View
                key={`cell-${ri}-${ci}`}
                style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 7 }}
              >
                <AppText
                  variant="caption"
                  style={{ color: colors.textSecondary, fontSize: 11 }}
                  numberOfLines={1}
                >
                  {String(cell)}
                </AppText>
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  );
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

  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [reportRange, setReportRange] = useState<AnalyticsRange>(() => ({
    start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    end: new Date(),
  }));
  const [reportFrequency] = useState<ChartFrequency>("Daily");

  const [fetchStartMs, setFetchStartMs] = useState<number>(
    () => Date.now() - 7 * 24 * 60 * 60 * 1000,
  );
  const [fetchEndMs, setFetchEndMs] = useState<number>(() => Date.now());

  const [exportingReport, setExportingReport] = useState<ReportType | null>(null);
  const [exportingScope, setExportingScope] = useState<ReportScope>("all");
  const [exportStatus, setExportStatus] = useState<ReportExportStatus>(null);
  const [exportResult, setExportResult] = useState<ReportExportResult>(null);
  const [exportFile, setExportFile] = useState<ReportFile | null>(null);
  const [exportSheetVisible, setExportSheetVisible] = useState(false);

  const analyticsRequestRef = useRef(0);
  const [views, setViews] = useState<AnalyticsViews>(createAnalyticsViews());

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

  const maxScrollOffset = () =>
    Math.max(0, contentHeightRef.current - viewportHeightRef.current);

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
        setExportResult({
          filename: reportFile.filename,
          folderLabel: "Device storage",
        });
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

  const updateViewFrequency = useCallback((key: AnalyticsViewKey, next: ChartFrequency) => {
    setViews((current) => ({
      ...current,
      [key]: {
        ...current[key],
        frequency: next,
      },
    }));
  }, []);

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

  const solarMetrics = useMemo(() => {
    const pts = solarData.solar;
    const collected = pts.reduce((s, p) => s + (p.energyWh || 0), 0);
    const peakGen = pts.reduce((m, p) => Math.max(m, p.peakW || 0), 0);
    const chargeStart = pts.find((p) => p.chargeStart)?.chargeStart ?? "—";
    return {
      collected: pts.length ? `${formatNumber(collected)} Wh` : "—",
      peakGen: pts.length ? `${formatNumber(peakGen)} W` : "—",
      peakTime: pts.length ? chargeStart : "—",
    };
  }, [solarData.solar]);

  const loadMetrics = useMemo(() => {
    const pts = loadData.load;
    const consumed = pts.reduce((s, p) => s + (p.energyWh || 0), 0);
    const peakLoad = pts.reduce((m, p) => Math.max(m, p.peakW || 0), 0);
    return {
      consumed: pts.length ? `${formatNumber(consumed)} Wh` : "—",
      peakLoad: pts.length ? `${formatNumber(peakLoad)} W` : "—",
      runtime: "—",
    };
  }, [loadData.load]);

  const activityMetrics = useMemo(() => {
    const slices = activityData.activity;
    const total = slices.reduce((s, sl) => s + sl.value, 0);
    const byKey = Object.fromEntries(slices.map((s) => [s.key, s])) as Record<string, { value: number; percent: number }>;
    const fmt = (k: string) => (total > 0 ? `${byKey[k]?.value ?? 0}` : "—");
    return {
      charging: fmt("charging"),
      discharging: fmt("discharging"),
      cycle: fmt("cycle"),
      idle: fmt("idle"),
      samples: total > 0 ? String(total) : "—",
    };
  }, [activityData.activity]);

  const solarRows = useMemo(
    () =>
      solarData.solar.map((p) => [
        p.label,
        `${formatNumber(p.energyWh)} Wh`,
        `${formatNumber(p.peakW)} W`,
        p.chargeStart ?? "—",
      ]),
    [solarData.solar],
  );

  const loadRows = useMemo(
    () =>
      loadData.load.map((p) => [
        p.label,
        `${formatNumber(p.energyWh)} Wh`,
        `${formatNumber(p.peakW)} W`,
        "—",
      ]),
    [loadData.load],
  );

  const activityRows = useMemo(
    () =>
      activityData.activity.map((s) => [s.label, String(s.value), `${s.percent}%`]),
    [activityData.activity],
  );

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
          <View style={styles.headerCard}>
            <AppText variant="body" style={styles.headerTitle}>
              {t("dashboard.analytics.title")}
            </AppText>
            <AppText variant="caption" style={styles.headerSubtitle}>
              {t("dashboard.analytics.subtitle")}
            </AppText>
          </View>

          <View style={styles.rangeCard}>
            <AppText variant="body" style={styles.rangeTitle}>
              Overall Report Date Range
            </AppText>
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
                  {exportingReport === "CSV" && exportingScope === "all" ? "Preparing..." : "Export CSV"}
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
                  {exportingReport === "PDF" && exportingScope === "all" ? "Preparing..." : "Print PDF"}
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

          <View style={styles.section}>
            <AppText variant="body" style={styles.sectionTitle}>Solar Yield</AppText>
            <View style={styles.metricRow}>
              <MetricTile label="Collected" value={solarMetrics.collected} colors={colors} />
              <MetricTile label="Peak Gen" value={solarMetrics.peakGen} colors={colors} />
              <MetricTile label="Charge Start" value={solarMetrics.peakTime} colors={colors} />
            </View>
            <LazyCard
              title="Solar Energy"
              subtitle="Solar generation and collection for the selected range."
              icon="sunny-outline"
              frequency={views.solar.frequency}
              onFrequencyChange={(next) => updateViewFrequency("solar", next)}
              footer={
                <View>
                  <DataTable headers={["Period", "Collected", "Peak Gen", "Charge Start"]} rows={solarRows} colors={colors} />
                  <View style={styles.scopeRow}>
                    <Pressable onPress={() => void generateReport("CSV", "solar")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonCsv, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export solar CSV">
                      <Ionicons name="download-outline" size={14} color={colors.onPrimary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.onPrimary }]}>Export CSV</AppText>
                    </Pressable>
                    <Pressable onPress={() => void generateReport("PDF", "solar")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonPdf, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export solar PDF">
                      <Ionicons name="document-outline" size={14} color={colors.primary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.primary }]}>Print PDF</AppText>
                    </Pressable>
                  </View>
                </View>
              }
            >
              <SolarEnergyChart points={solarData.solar} />
            </LazyCard>
          </View>

          <View style={styles.section}>
            <AppText variant="body" style={styles.sectionTitle}>Load Consumption</AppText>
            <View style={styles.metricRow}>
              <MetricTile label="Consumed" value={loadMetrics.consumed} colors={colors} />
              <MetricTile label="Peak Load" value={loadMetrics.peakLoad} colors={colors} />
              <MetricTile label="Runtime" value={loadMetrics.runtime} colors={colors} />
            </View>
            <LazyCard
              title="Load Energy"
              subtitle="Load consumption for the selected range."
              icon="bulb-outline"
              frequency={views.load.frequency}
              onFrequencyChange={(next) => updateViewFrequency("load", next)}
              footer={
                <View>
                  <DataTable headers={["Period", "Consumed", "Peak Load", "Runtime"]} rows={loadRows} colors={colors} />
                  <View style={styles.scopeRow}>
                    <Pressable onPress={() => void generateReport("CSV", "load")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonCsv, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export load CSV">
                      <Ionicons name="download-outline" size={14} color={colors.onPrimary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.onPrimary }]}>Export CSV</AppText>
                    </Pressable>
                    <Pressable onPress={() => void generateReport("PDF", "load")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonPdf, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export load PDF">
                      <Ionicons name="document-outline" size={14} color={colors.primary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.primary }]}>Print PDF</AppText>
                    </Pressable>
                  </View>
                </View>
              }
            >
              <LoadEnergyChart points={loadData.load} />
            </LazyCard>
          </View>

          <View style={styles.section}>
            <AppText variant="body" style={styles.sectionTitle}>Battery Activity</AppText>
            <View style={styles.metricRow}>
              <MetricTile label="Charging" value={activityMetrics.charging} colors={colors} />
              <MetricTile label="Discharging" value={activityMetrics.discharging} colors={colors} />
              <MetricTile label="Cycle" value={activityMetrics.cycle} colors={colors} />
              <MetricTile label="Idle" value={activityMetrics.idle} colors={colors} />
            </View>
            <LazyCard
              title="Battery Activity"
              subtitle="Battery status distribution for the selected range."
              icon="battery-half-outline"
              frequency={views.activity.frequency}
              onFrequencyChange={(next) => updateViewFrequency("activity", next)}
              footer={
                <View>
                  <AppText variant="caption" style={{ color: colors.textSecondary, marginTop: 4 }}>
                    Samples: {activityMetrics.samples}
                  </AppText>
                  <DataTable headers={["State", "Samples", "Share"]} rows={activityRows} colors={colors} />
                  <View style={styles.scopeRow}>
                    <Pressable onPress={() => void generateReport("CSV", "activity")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonCsv, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export battery activity CSV">
                      <Ionicons name="download-outline" size={14} color={colors.onPrimary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.onPrimary }]}>Export CSV</AppText>
                    </Pressable>
                    <Pressable onPress={() => void generateReport("PDF", "activity")} disabled={exportingReport !== null} style={({ pressed }) => [styles.scopeButton, styles.scopeButtonPdf, pressed && styles.pressed, exportingReport !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Export battery activity PDF">
                      <Ionicons name="document-outline" size={14} color={colors.primary} />
                      <AppText variant="caption" style={[styles.scopeButtonText, { color: colors.primary }]}>Print PDF</AppText>
                    </Pressable>
                  </View>
                </View>
              }
            >
              <BatteryActivityChart slices={activityData.activity} />
            </LazyCard>
          </View>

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
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: analyticsDimensions.horizontalPadding,
      paddingTop: analyticsDimensions.sectionSpacing,
      paddingBottom: analyticsDimensions.contentBottomPadding,
    },
    headerCard: {
      backgroundColor: colors.glass.white,
      borderWidth: analyticsDimensions.headerBorderWidth,
      borderColor: colors.cardBorder,
      borderRadius: analyticsDimensions.headerRadius,
      padding: 18,
      marginBottom: 20,
    },
    headerTitle: {
      color: colors.text,
      fontWeight: "700",
    },
    headerSubtitle: {
      color: colors.textSecondary,
      marginTop: 6,
      lineHeight: 20,
    },
    rangeCard: {
      backgroundColor: colors.glass.white,
      borderWidth: 2,
      borderColor: colors.cardBorder,
      borderRadius: 20,
      padding: 18,
      marginBottom: 18,
    },
    rangeTitle: {
      color: colors.text,
      fontWeight: "700",
      marginBottom: 12,
    },
    rangeRow: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 12,
    },
    dateInput: {
      flex: 1,
      borderWidth: 1.5,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
    },
    rangeActions: {
      flexDirection: "row",
      gap: 8,
    },
    exportButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 2,
      borderRadius: 12,
      minHeight: Control.button,
      paddingHorizontal: 10,
    },
    exportButtonCsv: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    exportButtonPdf: {
      backgroundColor: colors.surface,
      borderColor: colors.primary,
    },
    exportButtonText: {
      fontWeight: "700",
    },
    statusRow: {
      marginTop: 10,
      borderRadius: 10,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    statusInfo: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.border,
    },
    statusSuccess: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.primary,
    },
    statusError: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.error,
    },
    section: {
      width: "100%",
      marginBottom: analyticsDimensions.sectionSpacing,
    },
    sectionTitle: {
      color: colors.text,
      fontWeight: "700",
      marginBottom: 10,
    },
    metricRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 10,
    },
    scopeRow: {
      width: "100%",
      flexDirection: "row",
      gap: 8,
      marginTop: 12,
    },
    scopeButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 2,
      borderRadius: 12,
      minHeight: Control.button,
      paddingHorizontal: 10,
    },
    scopeButtonCsv: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    scopeButtonPdf: {
      backgroundColor: colors.surface,
      borderColor: colors.primary,
    },
    scopeButtonText: {
      fontWeight: "700",
    },
    pressed: { opacity: 0.72 },
    disabled: { opacity: 0.55 },
  });

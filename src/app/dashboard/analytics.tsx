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

import AnalyticsCards, {
  type ReportExportResult,
  type ReportExportStatus,
} from "@/components/AnalyticsCard";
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
import { Control, useScreenPadding } from "@/constants/sizing";
import { Radius } from "@/constants/theme";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import {
  buildAnalyticsCardData,
  createFrequencyRange,
  filterMonitoringHistoryByRange,
  getAnalyticsDayAnchor,
  downloadCsvOnWeb,
  downloadPdfOnWeb,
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

const QUICK_NAV_SCROLL_BOTTOM_MS = 400;
const QUICK_NAV_CATCH_UP_MS = 200;
const QUICK_NAV_BOTTOM_PIN_MS = 2000;

type AnalyticsViewKey = "solar" | "load" | "activity" | "report";

interface AnalyticsView {
  frequency: ChartFrequency;
  range: AnalyticsRange;
}

type AnalyticsViews = Record<AnalyticsViewKey, AnalyticsView>;

function createAnalyticsView(
  frequency: ChartFrequency,
  now: Date = new Date(),
): AnalyticsView {
  return {
    frequency,
    range: createFrequencyRange(
      frequency,
      getAnalyticsDayAnchor(now),
    ),
  };
}

function createAnalyticsViews(
  now: Date = new Date(),
): AnalyticsViews {
  return {
    solar: createAnalyticsView("Daily", now),
    load: createAnalyticsView("Daily", now),
    activity: createAnalyticsView("Daily", now),
    report: createAnalyticsView("Daily", now),
  };
}

function LazyCard(props: AnalyticsChartCardProps) {
  return (
    <LazyMount>
      <AnalyticsChartCard {...props} />
    </LazyMount>
  );
}

export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const screenPadding = useScreenPadding();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToTop = useScrollToTopController(scrollRef);
  const [scrollVisibility] = useState(() => createScrollVisibility());
  const scrollYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const bottomPinUntilRef = useRef(0);
  const [scrollOffset] = useState(() => new Animated.Value(0));

  const params = useLocalSearchParams<{ focus?: string | string[] }>();
  const focusParam = Array.isArray(params.focus)
    ? params.focus[0]
    : params.focus;
  const focusParamHandledRef = useRef(false);

  const [monitoringHistory, setMonitoringHistory] = useState<
    MonitoringHistoryRow[]
  >([]);

  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [reportRange, setReportRange] = useState<AnalyticsRange>({
    from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    to: new Date(),
  });
  const [reportFrequency, setReportFrequency] =
    useState<ChartFrequency>("Daily");

  const [fetchStartMs, setFetchStartMs] = useState<number>(
    Date.now() - 7 * 24 * 60 * 60 * 1000,
  );
  const [fetchEndMs, setFetchEndMs] = useState<number>(Date.now());

  const [exportingReport, setExportingReport] =
    useState<ReportType | null>(null);
  const [exportingScope, setExportingScope] =
    useState<ReportScope>("all");
  const [exportStatus, setExportStatus] =
    useState<ReportExportStatus | null>(null);
  const [exportResult, setExportResult] =
    useState<ReportExportResult | null>(null);
  const [exportSheetVisible, setExportSheetVisible] =
    useState(false);

  const analyticsRequestRef = useRef(0);

  const [views, setViews] = useState<AnalyticsViews>(createAnalyticsViews());

  const solarData = useMemo(() => {
    const view = views.solar;
    const rows = filterMonitoringHistoryByRange(
      monitoringHistory,
      view.range,
    );
    return buildAnalyticsCardData(
      rows,
      view.frequency,
      view.range,
    );
  }, [monitoringHistory, views.solar]);

  const loadData = useMemo(() => {
    const view = views.load;
    const rows = filterMonitoringHistoryByRange(
      monitoringHistory,
      view.range,
    );
    return buildAnalyticsCardData(
      rows,
      view.frequency,
      view.range,
    );
  }, [monitoringHistory, views.load]);

  const activityData = useMemo(() => {
    const view = views.activity;
    const rows = filterMonitoringHistoryByRange(
      monitoringHistory,
      view.range,
    );
    return buildAnalyticsCardData(
      rows,
      view.frequency,
      view.range,
    );
  }, [monitoringHistory, views.activity]);

  const loadAnalytics = useCallback(async () => {
    const requestId = ++analyticsRequestRef.current;
    const { monitoringHistory: monitoringRows } =
      await loadAnalyticsData({
        start: new Date(fetchStartMs),
        end: new Date(fetchEndMs),
      });

    if (requestId === analyticsRequestRef.current) {
      setMonitoringHistory(monitoringRows);
    }
  }, [fetchStartMs, fetchEndMs]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const { refreshing, onRefresh } = usePullToRefresh(loadAnalytics);

  useEffect(() => {
    const scrollListenerId = scrollOffset.addListener(
      ({ value }) => {
        scrollRef.current?.scrollTo({ y: value, animated: false });
      },
    );
    return () => {
      scrollOffset.removeListener(scrollListenerId);
    };
  }, [scrollOffset]);

  const maxScrollOffset = () =>
    Math.max(0, contentHeightRef.current - viewportHeightRef.current);

  const scrollToBottom = ({
    animated = true,
  }: { animated?: boolean } = {}) => {
    if (!scrollRef.current) {
      return;
    }
    bottomPinUntilRef.current =
      Date.now() + QUICK_NAV_BOTTOM_PIN_MS;
    if (!animated) {
      scrollOffset.setValue(maxScrollOffset());
      return;
    }
    Animated.timing(scrollOffset, {
      toValue: maxScrollOffset(),
      duration: QUICK_NAV_SCROLL_BOTTOM_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) {
        return;
      }
      scrollOffset.setValue(maxScrollOffset());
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
    if (Date.now() >= bottomPinUntilRef.current) {
      return;
    }
    const target = maxScrollOffset();
    if (target <= scrollYRef.current + 1) {
      return;
    }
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
      const { openReportWithSystemApp } = await import(
        "@/services/reportOpen"
      );
      await openReportWithSystemApp(file);
      return;
    }
    const { openReportPdfFile } = await import(
      "@/services/reportPrint"
    );
    await openReportPdfFile(file);
  }, []);

  const generateReport = useCallback(
    async (
      reportType: ReportType,
      reportScope: ReportScope = "all",
    ) => {
      if (exportingReport !== null) {
        return;
      }

      const reportHistory = filterMonitoringHistoryByRange(
        monitoringHistory,
        reportRange,
      );

      if (reportHistory.length === 0) {
        setExportStatus({
          kind: "info",
          message:
            "No historical analytics data is available for the selected date range.",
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

      setExportStatus({
        kind: "info",
        message: `Preparing ${scopeLabel} ${reportType} report…`,
      });

      const reportData = filterReportSectionsByScope(
        prepareReportData(
          reportHistory,
          reportFrequency,
          reportRange,
        ),
        reportScope,
      );

      if (Platform.OS === "web") {
        try {
          if (reportType === "CSV") {
            const csv = generateAdlaWattCsv(reportData);
            const filename = `adlawatt_${reportScope}_${reportFrequency.toLowerCase()}_report_${new Date()
              .toISOString()
              .slice(0, 10)}.csv`;
            downloadCsvOnWeb(csv, filename);
            setExportStatus({
              kind: "success",
              message: `${scopeLabel} CSV report downloaded.`,
            });
            return;
          }
          const pdf = await generateAdlaWattPdf(reportData);
          const filename = `adlawatt_${reportScope}_${reportFrequency.toLowerCase()}_report_${new Date()
            .toISOString()
            .slice(0, 10)}.pdf`;
          downloadPdfOnWeb(pdf, filename);
          setExportStatus({
            kind: "success",
            message: `${scopeLabel} PDF report downloaded.`,
          });
          return;
        } catch {
          setExportStatus({
            kind: "error",
            message:
              "The report could not be generated. Please try again.",
          });
          return;
        }
      }

      setExportingReport(reportType);
      setExportingScope(reportScope);

      try {
        const { buildReportCsvFile, buildReportPdfFile } =
          await import("@/services/reportPrint");
        const reportFile =
          reportType === "CSV"
            ? await buildReportCsvFile(reportData)
            : await buildReportPdfFile(reportData);

        if (Platform.OS === "web") {
          void openReportDirectly(reportFile);
        } else {
          const { Sharing } = await import("expo-sharing");
          await Sharing.shareAsync(reportFile.uri, {
            dialogTitle: `${scopeLabel} ${reportType} Report`,
          });
        }

        setExportStatus({
          kind: "success",
          message: `${scopeLabel} ${reportType} report ready.`,
        });
      } catch {
        setExportStatus({
          kind: "error",
          message:
            "The report could not be generated. Please try again.",
        });
      } finally {
        setExportingReport(null);
      }
    },
    [
      monitoringHistory,
      reportRange,
      reportFrequency,
      exportingReport,
    ],
  );

  const openExportedReport = useCallback(
    async (file: ReportFile) => {
      void openReportDirectly(file);
    },
    [openReportDirectly],
  );

  const updateViewFrequency = useCallback(
    (key: AnalyticsViewKey, next: ChartFrequency) => {
      setViews((current) => ({
        ...current,
        [key]: {
          ...current[key],
          frequency: next,
        },
      }));
    },
    []
  );


  const handleFromDateChange = useCallback((text: string) => {
    setFromDate(text);
    try {
      const d = new Date(text);
      if (!isNaN(d.getTime())) {
        setReportRange((prev) => ({ ...prev, from: d }));
        setFetchStartMs(d.getTime());
      }
    } catch {}
  }, []);

  const handleToDateChange = useCallback((text: string) => {
    setToDate(text);
    try {
      const d = new Date(text);
      if (!isNaN(d.getTime())) {
        setReportRange((prev) => ({ ...prev, to: d }));
        setFetchEndMs(d.getTime());
      }
    } catch {}
  }, []);

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      <NavBar />

      <PullRefreshScroll
        scrollRef={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenPadding },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={scrollToTop.reportScroll}
        refreshing={refreshing}
        onRefresh={onRefresh}
        refreshLabel={t("dashboard.common.pullToRefresh")}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* HEADER */}
        <View style={styles.headerCard}>
          <AppText variant="body" style={styles.headerTitle}>
            {t("dashboard.analytics.title")}
          </AppText>
          <AppText
            variant="caption"
            style={styles.headerSubtitle}
          >
            {t("dashboard.analytics.subtitle")}
          </AppText>
        </View>

        {/* OVERALL REPORT DATE RANGE */}
        <View style={styles.rangeCard}>
          <AppText variant="body" style={styles.rangeTitle}>
            {t("dashboard.analytics.overallReportRange")}
          </AppText>
          <View style={styles.rangeRow}>
            <TextInput
              style={styles.dateInput}
              value={fromDate}
              onChangeText={handleFromDateChange}
              placeholder={t("dashboard.analytics.fromDate")}
              placeholderTextColor={colors.onSurfaceMuted}
            />
            <TextInput
              style={styles.dateInput}
              value={toDate}
              onChangeText={handleToDateChange}
              placeholder={t("dashboard.analytics.toDate")}
              placeholderTextColor={colors.onSurfaceMuted}
            />
          </View>
          <View style={styles.rangeActions}>
            <Pressable
              onPress={() => {
                generateReport("CSV", "all");
              }}
              style={[
                styles.exportButton,
                styles.exportButtonCsv,
              ]}
              disabled={exportingReport !== null}
            >
              <Ionicons
                name="download-outline"
                size={16}
                color={colors.onPrimary}
              />
              <AppText
                variant="caption"
                style={styles.exportButtonText}
              >
                {t("dashboard.analytics.exportCsv")}
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                generateReport("PDF", "all");
              }}
              style={[
                styles.exportButton,
                styles.exportButtonPdf,
              ]}
              disabled={exportingReport !== null}
            >
              <Ionicons
                name="document-outline"
                size={16}
                color={colors.primary}
              />
              <AppText
                variant="caption"
                style={styles.exportButtonText}
              >
                {t("dashboard.analytics.printPdf")}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* SECTIONS */}
        <View style={styles.section}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.analytics.sections.solarYield")}
          </AppText>
          <LazyCard
            title="Solar Energy"
            subtitle={
              t("dashboard.analytics.sections.solarYieldSubtitle")
            }
            icon="sunny-outline"
            frequency={views.solar.frequency}
            onFrequencyChange={(next) =>
              updateViewFrequency("solar", next)
            }
            footer={
              <View style={styles.scopeRow}>
                <Pressable
                  onPress={() => generateReport("CSV", "solar")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonCsv,
                  ]}
                >
                  <Ionicons
                    name="download-outline"
                    size={14}
                    color={colors.onPrimary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.exportCsv")}
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => generateReport("PDF", "solar")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonPdf,
                  ]}
                >
                  <Ionicons
                    name="document-outline"
                    size={14}
                    color={colors.primary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.printPdf")}
                  </AppText>
                </Pressable>
              </View>
            }
          >
            <SolarEnergyChart points={solarData.solar} />
          </LazyCard>
        </View>

        <View style={styles.section}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.analytics.sections.loadConsumption")}
          </AppText>
          <LazyCard
            title="Load Energy"
            subtitle={
              t("dashboard.analytics.sections.loadConsumptionSubtitle")
            }
            icon="bulb-outline"
            frequency={views.load.frequency}
            onFrequencyChange={(next) =>
              updateViewFrequency("load", next)
            }
            footer={
              <View style={styles.scopeRow}>
                <Pressable
                  onPress={() => generateReport("CSV", "load")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonCsv,
                  ]}
                >
                  <Ionicons
                    name="download-outline"
                    size={14}
                    color={colors.onPrimary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.exportCsv")}
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => generateReport("PDF", "load")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonPdf,
                  ]}
                >
                  <Ionicons
                    name="document-outline"
                    size={14}
                    color={colors.primary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.printPdf")}
                  </AppText>
                </Pressable>
              </View>
            }
          >
            <LoadEnergyChart points={loadData.load} />
          </LazyCard>
        </View>

        <View style={styles.section}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.analytics.sections.batteryActivity")}
          </AppText>
          <LazyCard
            title="Battery Activity"
            subtitle={
              t("dashboard.analytics.sections.batteryActivitySubtitle")
            }
            icon="battery-half-outline"
            frequency={views.activity.frequency}
            onFrequencyChange={(next) =>
              updateViewFrequency("activity", next)
            }
            footer={
              <View style={styles.scopeRow}>
                <Pressable
                  onPress={() => generateReport("CSV", "activity")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonCsv,
                  ]}
                >
                  <Ionicons
                    name="download-outline"
                    size={14}
                    color={colors.onPrimary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.exportCsv")}
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => generateReport("PDF", "activity")}
                  disabled={exportingReport !== null}
                  style={[
                    styles.scopeButton,
                    styles.scopeButtonPdf,
                  ]}
                >
                  <Ionicons
                    name="document-outline"
                    size={14}
                    color={colors.primary}
                  />
                  <AppText
                    variant="caption"
                    style={styles.scopeButtonText}
                  >
                    {t("dashboard.analytics.printPdf")}
                  </AppText>
                </Pressable>
              </View>
            }
          >
            <BatteryActivityChart slices={activityData.activity} />
          </LazyCard>
        </View>

        <View style={styles.section}>
          <AnalyticsCards
            frequency={reportFrequency}
            onFrequencyChange={(next) => {
              // report view frequency handled by AnalyticsCards internally
            }}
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
            onOpenExportedReport={openExportedReport}
            onDismissExportResult={() =>
              setExportSheetVisible(false)
            }
          />
        </View>

        <Copyright />
      </PullRefreshScroll>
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
      backgroundColor: "#FFFFFF",
      borderWidth: 1.5,
      borderColor: "#E5E7EB",
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: "#1B241E",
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
      borderRadius: Radius.md,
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
    section: {
      width: "100%",
      marginBottom: analyticsDimensions.sectionSpacing,
    },
    sectionTitle: {
      color: colors.text,
      fontWeight: "700",
      marginBottom: 10,
    },
    scopeRow: {
      width: "100%",
      flexDirection: "row",
      gap: 8,
      marginTop: 14,
    },
    scopeButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 2,
      borderRadius: Radius.md,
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
  });



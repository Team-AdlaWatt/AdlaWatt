import { Ionicons } from "@expo/vector-icons";
import {
  useNavigation,
  useRouter,
} from "expo-router";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  AppState,
  BackHandler,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";

import ActivityCard from "@/components/ActivityCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import AcLoadCard from "@/components/dashboard/AcLoadCard";
import BatteryStatusCard from "@/components/dashboard/BatteryStatusCard";
import LiveSystemFlowCard from "@/components/dashboard/LiveSystemFlowCard";
import PowerHeadroomCard from "@/components/dashboard/PowerHeadroomCard";
import PvCard from "@/components/dashboard/PvCard";
import SystemAdvisoryBanner from "@/components/dashboard/SystemAdvisoryBanner";
import WeatherCard from "@/components/dashboard/WeatherCard";
import BatteryProtectionPanels from "@/components/recommendation/BatteryProtectionPanels";
import Copyright from "@/components/ui/Copyright";
import AppText from "@/components/ui/AppText";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import PlugInLoadModal from "@/components/forms/PlugInLoadModal";
import UnpluggedPopupModal from "@/components/forms/UnpluggedPopupModal";
import OverloadModal from "@/components/forms/OverloadModal";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { useLoadDetection } from "@/hooks/useLoadDetection";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { Routes } from "@/constants/routes";
import { useScreenPadding } from "@/constants/sizing";
import {
  type ResolvedElectronics,
} from "@/constants/electronicsCatalog";

import weatherJson from "@/data/weather.json";

import {
  type ForecastResult,
  getForecast,
} from "@/services/forecast";

import { canRefreshToday } from "@/services/weatherConfig";

import {
  type Coordinates,
  type WeatherData,
  WeatherError,
  getCurrentCoordinates,
  getLastKnownLocation,
  getWeather,
} from "@/services/weatherForecast";

import { useMonitoringContext } from "@/context/MonitoringContext";
import {
  fetchSelectedElectronics,
} from "@/services/electronicsService";
import {
  type BatteryStateInput,
} from "@/services/recommendation";
import {
  computeBatteryEnergy,
  computeBatteryEnergyProjection,
} from "@/services/batteryEnergy";
import {
  deriveProtectionState,
} from "@/services/batteryProtection";
import {
  evaluateSelection,
} from "@/services/recommendationSelection";
import {
  deriveSystemAdvisories,
  getSystemFlowMetrics,
  type FlowNode,
} from "@/services/systemFlow";
import { logPower } from "@/services/activityLogService";
import { formatLastSeen } from "@/utils/monitoringDisplay";
import { useConnectivity } from "@/hooks/useConnectivity";
import { maybeScheduleLowSunAdvisory } from "@/services/reminderService";
import { useTranslation } from "react-i18next";

// ============================================================
// WEATHER AUTO-REFRESH
// ============================================================

const WEATHER_REFRESH_INTERVAL_MS =
  weatherJson.timing.autoRefreshMs;

const FORECAST_REFRESH_INTERVAL_MS =
  weatherJson.timing.forecastRefreshMs;

// ============================================================
// DASHBOARD SCREEN
// ============================================================

type BeforeRemoveNavigation = {
  addListener: (
    event: "beforeRemove",
    handler: (event: {
      preventDefault: () => void;
    }) => void,
  ) => () => void;
};

export default function DashboardScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const router = useRouter();
  const navigation =
    useNavigation() as unknown as BeforeRemoveNavigation;

  const screenPadding = useScreenPadding();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );
  const scrollRef =
    useRef<ScrollViewInstance>(null);

  const [focusedNode, setFocusedNode] =
    useState<FlowNode | null>(null);

  const scrollToTop =
    useScrollToTopController(scrollRef);

  const {
    monitoring,
    stale,
    cachedAt,
    refresh: refreshMonitoring,
    deviceOnline,
    dbReadingFresh,
  } = useMonitoringContext();

  const [
    dashboardElectronics,
    setDashboardElectronics,
  ] = useState<ResolvedElectronics[]>([]);

  const [
    forcedElectronicsModalVisible,
    setForcedElectronicsModalVisible,
  ] = useState(false);

  const [unpluggedModalVisible, setUnpluggedModalVisible] = useState(false);
  const [unpluggedAppliance, setUnpluggedAppliance] = useState("");
  const [overloadModalVisible, setOverloadModalVisible] = useState(false);

  useEffect(() => {
    if (!forcedElectronicsModalVisible) {
      return;
    }

    const removeBeforeRemove = navigation.addListener(
      "beforeRemove",
      (event) => {
        event.preventDefault();
      },
    );
    const backSubscription =
      BackHandler.addEventListener(
        "hardwareBackPress",
        () => true,
      );

    return () => {
      removeBeforeRemove();
      backSubscription.remove();
    };
  }, [forcedElectronicsModalVisible, navigation]);

  const reloadDashboardElectronics =
    useCallback(async () => {
      try {
        const items =
          await fetchSelectedElectronics();
        setDashboardElectronics(items);
      } catch {
        setDashboardElectronics([]);
      }
    }, []);

  useEffect(() => {
    let cancelled = false;

    fetchSelectedElectronics()
      .then((items) => {
        if (!cancelled) {
          setDashboardElectronics(items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDashboardElectronics([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadConfirmed = useCallback(() => {
    setForcedElectronicsModalVisible(true);
  }, []);

  const { detected: unlistedLoadDetected } =
    useLoadDetection({
      loadW: monitoring?.current_load ?? null,
      lastSeenAt: monitoring?.last_seen ?? null,
      enabled:
        Boolean(deviceOnline) &&
        !stale &&
        !forcedElectronicsModalVisible,
      onConfirmed: handleLoadConfirmed,
    });

  const handleForcedElectronicsDone = useCallback(() => {
    void reloadDashboardElectronics();
  }, [reloadDashboardElectronics]);

  const handleForcedCustomChange = useCallback(() => {
    void reloadDashboardElectronics();
  }, [reloadDashboardElectronics]);

  const handleUnplugged = useCallback((name: string) => {
    setUnpluggedAppliance(name);
    setUnpluggedModalVisible(true);
  }, []);

  const handleOverload = useCallback(() => {
    setOverloadModalVisible(true);
  }, []);

  const recommendationBattery =
    useMemo<BatteryStateInput | null>(
      () =>
        monitoring
          ? {
              soc:
                monitoring.battery_level ?? 0,
              voltage:
                monitoring.voltage ?? 0,
              remainingWh:
                monitoring.watt_hours ?? 0,
              dod:
                monitoring.dod_status ??
                undefined,
              currentLoadW:
                monitoring.current_load ??
                undefined,
            }
          : null,
      [monitoring],
    );

  const combinedRecommendation = useMemo(
    () =>
      evaluateSelection(
        recommendationBattery,
        dashboardElectronics.map((item) => ({
          id: item.id,
          name: item.name,
          watts: item.display,
          area: item.area,
          imageKey:
            item.source === "catalog"
              ? item.id
              : null,
          imageUrl: item.imageUrl ?? null,
        })),
        {
          deviceOnline: deviceOnline ?? false,
          readingFresh: dbReadingFresh,
        },
      ),
    [
      recommendationBattery,
      dashboardElectronics,
      deviceOnline,
      dbReadingFresh,
    ],
  );

  const batteryEnergy = useMemo(
    () =>
      computeBatteryEnergy({
        wattHours:
          monitoring?.watt_hours ?? null,
        batteryLevel:
          monitoring?.battery_level ?? null,
        deviceOnline: deviceOnline ?? false,
        readingFresh: dbReadingFresh,
      }),
    [monitoring, deviceOnline, dbReadingFresh],
  );

  const energyProjection = useMemo(
    () =>
      computeBatteryEnergyProjection({
        snapshot: batteryEnergy,
        currentLoadW:
          monitoring?.current_load ?? null,
        solarInputW:
          monitoring?.solar_input ?? null,
      }),
    [
      batteryEnergy,
      monitoring?.current_load,
      monitoring?.solar_input,
    ],
  );

  const systemFlow = useMemo(
    () =>
      getSystemFlowMetrics({
        soc: monitoring?.battery_level,
        loadW: monitoring?.current_load,
        solarW: monitoring?.solar_input,
        usableWh: batteryEnergy.usableWh,
        energyStatus: batteryEnergy.status,
        online:
          Boolean(deviceOnline) && !stale,
      }),
    [
      batteryEnergy.status,
      batteryEnergy.usableWh,
      deviceOnline,
      monitoring?.battery_level,
      monitoring?.current_load,
      monitoring?.solar_input,
      stale,
    ],
  );

  const batteryProtection = useMemo(
    () =>
      deriveProtectionState({
        energy: batteryEnergy,
        voltage:
          monitoring?.voltage ?? null,
        dodStatus:
          monitoring?.dod_status ?? null,
        currentLoadW:
          monitoring?.current_load ?? null,
        selectedBatterySideW:
          combinedRecommendation.status ===
          "ready"
            ? combinedRecommendation.selectedBatterySideW
            : 0,
      }),
    [
      batteryEnergy,
      combinedRecommendation,
      monitoring,
    ],
  );

  const previousUnlistedLoadRef = useRef(false);

  useEffect(() => {
    const deltaW =
      batteryProtection.newLoadDeltaW > 0
        ? batteryProtection.newLoadDeltaW
        : Math.max(
            0,
            (monitoring?.current_load ?? 0) -
              combinedRecommendation.selectedAcW,
          );

    if (
      unlistedLoadDetected &&
      !previousUnlistedLoadRef.current
    ) {
      logPower.unlistedLoad(deltaW);
    }

    if (
      !unlistedLoadDetected &&
      previousUnlistedLoadRef.current
    ) {
      logPower.recovered();
    }

    previousUnlistedLoadRef.current =
      unlistedLoadDetected;
  }, [
    batteryProtection.newLoadDeltaW,
    combinedRecommendation.selectedAcW,
    monitoring?.current_load,
    unlistedLoadDetected,
  ]);

  const systemAdvisories = useMemo(
    () =>
      deriveSystemAdvisories({
        metrics: systemFlow,
        soc: monitoring?.battery_level,
        loadW: monitoring?.current_load,
        selectedLoadW:
          combinedRecommendation.selectedAcW,
        usableWh: batteryEnergy.usableWh,
        unlistedLoadDetected,
      }),
    [
      batteryEnergy.usableWh,
      combinedRecommendation.selectedAcW,
      monitoring?.battery_level,
      monitoring?.current_load,
      systemFlow,
      unlistedLoadDetected,
    ],
  );

  const primarySystemAdvisory =
    systemAdvisories.find(
      (advisory) =>
        advisory.key === "unlistedLoad" ||
        advisory.key === "headroom" ||
        advisory.key === "inverterGuidance",
    ) ?? null;

  const { connected } = useConnectivity();

  const phoneOffline =
    connected === false;

  const deviceOffline =
    monitoring !== null && !deviceOnline;

  const showStatusBanner =
    phoneOffline || deviceOffline;

  const lastUpdatedLabel =
    cachedAt !== null
      ? new Date(
          cachedAt,
        ).toLocaleTimeString()
      : null;

  const lastSeenLabel =
    formatLastSeen(monitoring?.last_seen);

  const statusBannerTitle = phoneOffline
    ? t("dashboard.home.offlineBanner")
    : t(
        "dashboard.home.deviceOfflineBanner",
      );

  const statusBannerSubtitle = deviceOffline
    ? lastSeenLabel
      ? t(
          "dashboard.home.deviceLastSeen",
          { time: lastSeenLabel },
        )
      : t(
          "dashboard.home.deviceLastSeenUnavailable",
        )
    : phoneOffline && stale && lastUpdatedLabel
      ? t(
          "dashboard.home.lastUpdated",
          { time: lastUpdatedLabel },
        )
      : null;

  // ==========================================================
  // WEATHER STATE
  // ==========================================================

  const [weather, setWeather] =
    useState<WeatherData | null>(null);

  const [weatherLoading, setWeatherLoading] =
    useState(true);

  const [weatherError, setWeatherError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [todayRefreshing, setTodayRefreshing] =
    useState(false);

  const todayInflightRef = useRef(false);

  const lastAttemptFailedRef = useRef(false);

  const lastFetchRef =
    useRef<number | null>(null);

  const [forecast, setForecast] =
    useState<ForecastResult | null>(null);

  const [forecastLoading, setForecastLoading] =
    useState(true);

  const [forecastError, setForecastError] =
    useState("");

  const hasLoadedForecast = useRef(false);

  const hasLoadedWeather = useRef(false);

  const screenMounted = useRef(true);

  const loadWeather = useCallback(
    async (options?: {
      fresh?: boolean;
      coordinates?: Coordinates;
    }) => {
      try {
        if (
          screenMounted.current &&
          !hasLoadedWeather.current
        ) {
          setWeatherLoading(true);
        }

        const current = await getWeather(options);

        if (!screenMounted.current) {
          return;
        }

        hasLoadedWeather.current = true;

        lastAttemptFailedRef.current = false;

        setWeather(current);
        setWeatherError(null);
      } catch (error) {
        console.warn(
          "Weather refresh failed:",
          error instanceof Error
            ? error.message
            : error,
        );

        if (!screenMounted.current) {
          return;
        }

        lastAttemptFailedRef.current = true;

        setWeatherError(
          error instanceof WeatherError
            ? {
                code: error.code,
                message: error.message,
              }
            : {
                code: "unknown",
                message:
                  error instanceof Error
                    ? error.message
                    : "Weather unavailable.",
              },
        );

        if (!hasLoadedWeather.current) {
          setWeather(null);
        }
      } finally {
        lastFetchRef.current = Date.now();

        if (screenMounted.current) {
          setWeatherLoading(false);
        }
      }
    },
    [],
  );

  const loadForecast = useCallback(
    async (coordinates?: Coordinates) => {
      try {
        if (
          screenMounted.current &&
          !hasLoadedForecast.current
        ) {
          setForecastLoading(true);
        }

        const fix =
          coordinates ??
          getLastKnownLocation() ??
          (await getCurrentCoordinates());

        const result = await getForecast(
          fix.lat,
          fix.lon
        );

        if (!screenMounted.current) {
          return;
        }

        hasLoadedForecast.current = true;

        setForecast(result);

        void maybeScheduleLowSunAdvisory(
          result,
        ).catch(() => {});

        setForecastError("");
      } catch (error) {
        console.warn(
          "Forecast refresh failed:",
          error instanceof Error
            ? error.message
            : error
        );

        if (!screenMounted.current) {
          return;
        }

        if (!hasLoadedForecast.current) {
          setForecastError(
            error instanceof Error
              ? error.message
              : t("dashboard.home.forecastFailed"),
          );
        }
      } finally {
        if (screenMounted.current) {
          setForecastLoading(false);
        }
      }
    },
    [t]
  );

  const fetchFreshWeatherSession =
    useCallback(async () => {
      let fix: Coordinates | null = null;

      try {
        fix =
          await getCurrentCoordinates({
            fresh: true,
          });
      } catch {
        fix = null;
      }

      if (fix) {
        await Promise.all([
          loadWeather({ coordinates: fix }),
          loadForecast(fix),
        ]);

        return;
      }

      await loadWeather({ fresh: true });

      await loadForecast();
    }, [loadWeather, loadForecast]);

  const refreshToday = useCallback(async () => {
    if (
      !screenMounted.current ||
      todayInflightRef.current ||
      (!lastAttemptFailedRef.current &&
        !canRefreshToday(lastFetchRef.current))
    ) {
      return;
    }

    todayInflightRef.current = true;

    setTodayRefreshing(true);

    try {
      await fetchFreshWeatherSession();
    } finally {
      todayInflightRef.current = false;

      if (screenMounted.current) {
        setTodayRefreshing(false);
      }
    }
  }, [fetchFreshWeatherSession]);

  const loadSession = useCallback(async () => {
    await Promise.all([
      refreshMonitoring(),
      fetchFreshWeatherSession(),
    ]);
  }, [
    refreshMonitoring,
    fetchFreshWeatherSession,
  ]);

  const {
    refreshing: sessionRefreshing,
    onRefresh: onPullRefresh,
  } = usePullToRefresh(loadSession);

  useEffect(() => {
    screenMounted.current = true;

    void fetchFreshWeatherSession();

    const refreshInterval = setInterval(() => {
      loadWeather();
    }, WEATHER_REFRESH_INTERVAL_MS);

    const forecastInterval = setInterval(() => {
      loadForecast();
    }, FORECAST_REFRESH_INTERVAL_MS);

    const foregroundSub =
      AppState.addEventListener(
        "change",
        (state) => {
          if (state !== "active") {
            return;
          }

          const last = lastFetchRef.current;

          const shouldRefreshForecast =
            last === null ||
            Date.now() - last >
              FORECAST_REFRESH_INTERVAL_MS;

          void loadWeather().finally(() => {
            if (
              shouldRefreshForecast &&
              screenMounted.current
            ) {
              void loadForecast();
            }
          });
        },
      );

    return () => {
      screenMounted.current = false;

      clearInterval(refreshInterval);

      clearInterval(forecastInterval);

      foregroundSub.remove();
    };
  }, [fetchFreshWeatherSession, loadForecast, loadWeather]);

  // ==========================================================
  // DERIVED VALUES FOR PROTOTYPE UI
  // ==========================================================

  const isOnline = Boolean(deviceOnline) && !stale;
  const batteryPct = monitoring?.battery_level ?? 0;
  const isCutoff = batteryPct <= 20;
  const isEarlyWarning = batteryPct > 20 && batteryPct <= 40;

  const solarWatts = monitoring?.solar_input ?? 0;
  const loadWatts = monitoring?.current_load ?? 0;
  const batteryVoltage = monitoring?.voltage ?? 0;

  const headroomW = Math.max(0, 750 - loadWatts);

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
          styles.scrollContent,
          { paddingHorizontal: screenPadding },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={scrollToTop.reportScroll}
        scrollEventThrottle={16}
        refreshing={sessionRefreshing}
        onRefresh={onPullRefresh}
        refreshLabel={t(
          "dashboard.common.pullToRefresh",
        )}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* TOP QUICK ACTION BAR */}
        <View style={styles.quickActionBar}>
          <View style={styles.quickActionLeft}>
            <View style={styles.onlineDotWrap}>
              <View
                style={[
                  styles.onlineDot,
                  isOnline && styles.onlineDotActive,
                ]}
              />
            </View>
            <View>
              <AppText variant="body" style={styles.quickActionTitle}>
                {t("dashboard.home.title")}
              </AppText>
              <AppText variant="caption" style={styles.quickActionSubtitle}>
                {t("dashboard.home.subtitle")}
              </AppText>
            </View>
          </View>
          <View style={styles.quickActionRight}>
            <Pressable style={styles.demoButton} onPress={handleOverload}>
              <Ionicons name="alert-circle-outline" size={16} color="#FFFFFF" />
              <AppText variant="caption" style={styles.demoButtonText}>
                {t("dashboard.home.simulateOverload", { defaultValue: "Simulate Overload" })}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* BATTERY CUTOFF WARNING (pulsing, red) */}
        {isCutoff && (
          <View style={[styles.warningBanner, styles.warningBannerCutoff]}>
            <Ionicons name="alert-circle-outline" size={18} color="#FFFFFF" />
            <View style={styles.warningTextWrap}>
              <AppText variant="body" style={styles.warningTitle}>
                {t("dashboard.home.batteryCutoffTitle", { defaultValue: "Battery at 20% Reserve Cutoff" })}
              </AppText>
              <AppText variant="caption" style={styles.warningSubtitle}>
                {t("dashboard.home.batteryCutoffSubtitle", { defaultValue: "CANNOT be used! Recharge required." })}
              </AppText>
            </View>
          </View>
        )}

        {/* EARLY WARNING BANNER (amber, 30-40%) */}
        {isEarlyWarning && (
          <View style={[styles.warningBanner, styles.warningBannerEarly]}>
            <Ionicons name="warning-outline" size={18} color="#FFFFFF" />
            <View style={styles.warningTextWrap}>
              <AppText variant="body" style={styles.warningTitle}>
                {t("dashboard.home.earlyWarningTitle", { defaultValue: "Battery Low (30-40%)" })}
              </AppText>
              <AppText variant="caption" style={styles.warningSubtitle}>
                {t("dashboard.home.earlyWarningSubtitle", { defaultValue: "Safe limit reduced — add loads carefully." })}
              </AppText>
            </View>
          </View>
        )}

        {/* STATUS BANNER (phone or device offline) */}
        {showStatusBanner ? (
          <View style={styles.offlineBanner}>
            <Ionicons
              name={
                phoneOffline
                  ? "cloud-offline-outline"
                  : "hardware-chip-outline"
              }
              size={20}
              color={colors.severity.elevated.text}
            />
            <View style={styles.offlineTextWrap}>
              <AppText
                variant="body"
                style={styles.offlineTitle}
              >
                {statusBannerTitle}
              </AppText>
              {statusBannerSubtitle ? (
                <AppText
                  variant="caption"
                  style={styles.offlineSubtitle}
                >
                  {statusBannerSubtitle}
                </AppText>
              ) : null}
            </View>
          </View>
        ) : null}

        <BatteryProtectionPanels
          protection={batteryProtection}
          usableWh={batteryEnergy.usableWh}
          usablePercent={batteryEnergy.usablePercent}
          onCriticalReview={() => {
            router.push(Routes.ELECTRONICS);
          }}
        />

        <SystemAdvisoryBanner
          advisory={primarySystemAdvisory}
          onAction={() => {
            router.push(Routes.ELECTRONICS);
          }}
        />

        {/* REAL-TIME MONITORING */}
        <View style={styles.section}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.home.realtimeMonitoring")}
          </AppText>

          <View style={styles.metricRow}>
            <View style={[styles.metricCard, focusedNode === "pv" && styles.highlightCard]}>
              <PvCard
                monitoring={monitoring}
                online={isOnline}
              />
            </View>

            <View style={[styles.metricCard, focusedNode === "battery" && styles.highlightCard]}>
              <BatteryStatusCard
                monitoring={monitoring}
                online={isOnline}
              />
            </View>

            <View style={[styles.metricCard, focusedNode === "load" && styles.highlightCard]}>
              <AcLoadCard
                monitoring={monitoring}
                online={isOnline}
              />
            </View>
          </View>
        </View>

        <LiveSystemFlowCard
          solarW={monitoring?.solar_input}
          batterySoc={monitoring?.battery_level}
          loadW={monitoring?.current_load}
          metrics={systemFlow}
          focusedNode={focusedNode}
          onNodePress={(node) =>
            setFocusedNode((current) =>
              current === node ? null : node,
            )
          }
        />

        <PowerHeadroomCard
          metrics={systemFlow}
          detail={
            forecast?.upcoming?.[0]
              ?.peakDescription
              ? `Forecast: ${forecast.upcoming[0].peakDescription}`
              : null
          }
          onPress={() => {
            router.push(Routes.ELECTRONICS);
          }}
        />

        {/* WEATHER */}
        <WeatherCard
          weather={weather}
          weatherError={weatherError}
          loading={weatherLoading}
          forecast={forecast}
          forecastLoading={forecastLoading}
          forecastError={forecastError}
          onRefreshToday={refreshToday}
          todayRefreshing={todayRefreshing}
        />

        {/* RECENT ACTIVITY */}
        <View style={styles.section}>
          <ActivityCard />
        </View>

        {/* COPYRIGHT */}
        <Copyright />
      </PullRefreshScroll>

      {/* MODALS */}
      <PlugInLoadModal
        visible={forcedElectronicsModalVisible}
        onClose={() => {
          setForcedElectronicsModalVisible(false);
        }}
        onSubmit={(payload) => {
          setForcedElectronicsModalVisible(false);
          void reloadDashboardElectronics();
        }}
      />

      <UnpluggedPopupModal
        visible={unpluggedModalVisible}
        applianceName={unpluggedAppliance}
        onClose={() => {
          setUnpluggedModalVisible(false);
        }}
        onConfirm={() => {
          setUnpluggedModalVisible(false);
          void reloadDashboardElectronics();
        }}
      />

      <OverloadModal
        visible={overloadModalVisible}
        onClose={() => {
          setOverloadModalVisible(false);
        }}
        onUnplug={() => {
          setOverloadModalVisible(false);
          void reloadDashboardElectronics();
        }}
        onCutoff={() => {
          setOverloadModalVisible(false);
        }}
      />

      </ScreenContainer2>
    );
  }

const dashboardDimensions = {
  horizontalPadding: 16,
  sectionSpacing: 18,
  cardRadius: 16,
  monitorGap: 10,
};

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },

    scrollContent: {
      paddingHorizontal: dashboardDimensions.horizontalPadding,
      paddingTop: 20,
      paddingBottom: 24,
    },

    quickActionBar: {
      backgroundColor: colors.glass.white,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: dashboardDimensions.cardRadius,
      padding: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },

    quickActionLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    quickActionRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    onlineDotWrap: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: "#0B7A4B",
    },

    onlineDotActive: {
      // handled by animation class in web; here we use a static green
    },

    quickActionTitle: {
      color: colors.text,
      fontWeight: "700",
    },

    quickActionSubtitle: {
      color: colors.textSecondary,
      fontSize: 12,
    },

    demoButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },

    demoButtonText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: "700",
    },

    warningBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderRadius: dashboardDimensions.cardRadius,
      padding: 12,
      marginBottom: 14,
    },

    warningBannerCutoff: {
      backgroundColor: "#FEE2E2",
      borderWidth: 2,
      borderColor: "#7F1D1D",
    },

    warningBannerEarly: {
      backgroundColor: "#FEF3C7",
      borderWidth: 2,
      borderColor: "#92400E",
    },

    warningTextWrap: {
      flex: 1,
    },

    warningTitle: {
      color: "#1B241E",
      fontWeight: "700",
      fontSize: 14,
    },

    warningSubtitle: {
      color: "#1B241E",
      marginTop: 2,
      fontSize: 12,
    },

    offlineBanner: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.severity.elevated.bg,
      borderWidth: 2,
      borderColor: colors.severity.elevated.border,
      borderRadius: dashboardDimensions.cardRadius,
      padding: 12,
      marginBottom: 18,
    },

    offlineTextWrap: {
      flex: 1,
    },

    offlineTitle: {
      color: colors.severity.elevated.text,
      fontWeight: "700",
      fontSize: 14,
    },

    offlineSubtitle: {
      color: colors.severity.elevated.text,
      marginTop: 2,
    },

    section: {
      width: "100%",
      marginBottom: dashboardDimensions.sectionSpacing,
    },

    sectionTitle: {
      color: colors.text,
      fontWeight: "700",
      marginBottom: 10,
    },

    metricRow: {
      width: "100%",
      flexDirection: "row",
      alignItems: "stretch",
      gap: dashboardDimensions.monitorGap,
    },

    metricCard: {
      flex: 1,
      minWidth: 0,
    },

    highlightCard: {
      borderColor: colors.secondary,
      borderRadius: 18,
      borderWidth: 2,
      padding: 2,
    },
  });



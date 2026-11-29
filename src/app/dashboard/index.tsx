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
import ChartCard from "@/components/ChartCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import LiveSystemFlowCard from "@/components/dashboard/LiveSystemFlowCard";
import PowerHeadroomCard from "@/components/dashboard/PowerHeadroomCard";
import SystemAdvisoryBanner from "@/components/dashboard/SystemAdvisoryBanner";
import BatteryEnergyCard from "@/components/recommendation/BatteryEnergyCard";
import BatteryProtectionPanels from "@/components/recommendation/BatteryProtectionPanels";
import Copyright from "@/components/ui/Copyright";
import ElectronicsModal from "@/components/forms/ElectronicsModal";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import AppText from "@/components/ui/AppText";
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
import {
  getEstimatedTimeRemaining,
  MISSING_ETR,
} from "@/utils/estimatedTimeRemaining";
import { useConnectivity } from "@/hooks/useConnectivity";
import { maybeScheduleLowSunAdvisory } from "@/services/reminderService";
import { useTranslation } from "react-i18next";

// ============================================================
// WEATHER AUTO-REFRESH
// ============================================================

// The weather is re-fetched on this interval so the displayed
// temperature never stays frozen for too long. The forecast
// changes slowly, so it polls every 3 hours instead — faster
// returns the same 3-hour slots and wastes free calls. All
// values come from weather.json.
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

  // Responsive gutter: 16/20/24 by phone width (UI-STANDARDS.md).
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

  // ==========================================================
  // ADLAWATT MONITORING
  //
  // Source:
  // Supabase / monitoringService
  //
  // This remains completely independent from weather.
  // ==========================================================

  const {
    monitoring,
    loading,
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

  const energyTimeRemaining = useMemo(() => {
    if (
      !monitoring ||
      !deviceOnline ||
      stale ||
      batteryEnergy.status === "waiting"
    ) {
      return MISSING_ETR;
    }

    return getEstimatedTimeRemaining({
      batteryStatus:
        monitoring.battery_status,
      wattHours: monitoring.watt_hours,
      batteryLevel: monitoring.battery_level,
      currentLoad: monitoring.current_load,
      solarInput: monitoring.solar_input,
    });
  }, [
    batteryEnergy.status,
    deviceOnline,
    monitoring,
    stale,
  ]);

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

  // Phone-side connectivity (distinct from device status):
  // offline shows the cached readings plus a banner instead
  // of nulls. Banner renders only on explicit false — never
  // on first paint while NetInfo still resolves.
  const { connected } = useConnectivity();

  const phoneOffline =
    connected === false;

  // Only flag the device offline once a row exists; a null
  // row is "no data yet", not a stale device.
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
  //
  // Source:
  // OpenWeatherMap API / weatherForecast.ts (current) and
  // forecast.ts (upcoming 5 days). Forecast has its own
  // loading and error states so it never affects the
  // Supabase monitoring cards or the current-weather card.
  // ==========================================================

  const [weather, setWeather] =
    useState<WeatherData | null>(null);

  const [weatherLoading, setWeatherLoading] =
    useState(true);

  // Last live-fetch failure (code + message from
  // WeatherError). Drives the Today card's location/error
  // state — never masked by stored data, cleared on success.
  const [weatherError, setWeatherError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  // Manual Today-card refresh state: busy flag for the
  // card plus an in-flight guard so tap storms collapse
  // into one fetch. lastFetchRef stamps every attempt for
  // the 2-minute tap block and the foreground age gate.
  const [todayRefreshing, setTodayRefreshing] =
    useState(false);

  const todayInflightRef = useRef(false);

  // True while the most recent weather attempt failed.
  // Lets "Try again" bypass the 2-minute quota gate —
  // a failure must never lock the user out of a retry.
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

  // ==========================================================
  // LOAD CURRENT WEATHER
  // ==========================================================

  const loadWeather = useCallback(
    async (options?: {
      fresh?: boolean;
      coordinates?: Coordinates;
    }) => {
      try {
        // Only show the loading state on the first fetch;
        // background refreshes keep the last known value.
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
        // Keep the last known value on background refresh
        // failures; only blank the card if nothing has
        // loaded yet. The error (code + message) always
        // reaches the card so location problems surface as
        // an explicit state instead of silent stale sky.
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

  // ==========================================================
  // LOAD 5-DAY FORECAST
  // ==========================================================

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

        // Low-sun advisory: self-gated on the reminders
        // switch inside the service (OFF cancels instead).
        // Fire-and-forget so forecast rendering never waits.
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

        // Keep the last known strip on background failures;
        // only surface the error when nothing loaded yet.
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

  // ==========================================================
  // FRESH WEATHER SESSION (shared fix)
  //
  // One fresh GPS fix shared by the current-weather and
  // forecast legs, which then fetch fully in parallel on
  // the same cell. Previously the forecast fetch waited
  // behind the weather leg — on web the unbounded browser
  // fix plus a serial fetch pushed it past its 8s abort
  // budget on slow links, so pulls timed out while mounts
  // (parallel fast-path fetches) succeeded. If the shared
  // fix itself fails, each leg falls back to resolving its
  // own coordinates, exactly like before.
  // ==========================================================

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

  // ==========================================================
  // MANUAL TODAY REFRESH (tap the Today card)
  //
  // Blocked within 2 minutes of the last attempt (OWM model
  // data will not have changed) and while a fetch is already
  // in flight, so tap storms collapse into one request.
  // Manual taps force a fresh GPS fix for accuracy; auto
  // interval + foreground resume reuse the fast path.
  // ==========================================================

  const refreshToday = useCallback(async () => {
    if (
      !screenMounted.current ||
      todayInflightRef.current ||
      // A failed attempt (e.g. location denied) must stay
      // retryable — the 2-minute quota gate only protects
      // successful refreshes.
      (!lastAttemptFailedRef.current &&
        !canRefreshToday(lastFetchRef.current))
    ) {
      return;
    }

    todayInflightRef.current = true;

    setTodayRefreshing(true);

    try {
      // Fresh GPS for Today; forecast shares the same fix,
      // so both cards stay on the same location.
      await fetchFreshWeatherSession();
    } finally {
      todayInflightRef.current = false;

      if (screenMounted.current) {
        setTodayRefreshing(false);
      }
    }
  }, [fetchFreshWeatherSession]);

  // ==========================================================
  // PULL-TO-REFRESH (drag from under the NavBar)
  //
  // Re-fetches the whole session: monitoring row plus fresh-
  // GPS weather and forecast. Unlike the Today-card tap above,
  // this path has no 2-minute gate — the shared hook's
  // in-flight guard is the only lock, so the next pull works
  // the moment this one finishes.
  // ==========================================================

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

    // Initial fetch: one GPS fix is shared by the current
    // weather and forecast legs so both describe the same
    // resolved place.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount + interval weather fetch is the effect's purpose
    void fetchFreshWeatherSession();

    // Keep the temperature from staying frozen by
    // re-fetching on fixed intervals: live weather every
    // 10 minutes, forecast every 3 hours (its 3-hour slots
    // never change faster than that).
    const refreshInterval = setInterval(() => {
      loadWeather();
    }, WEATHER_REFRESH_INTERVAL_MS);

    const forecastInterval = setInterval(() => {
      loadForecast();
    }, FORECAST_REFRESH_INTERVAL_MS);

    // Refetch when the app returns to the foreground so a
    // unit left open (or backgrounded past the interval)
    // repaints without waiting for the next tick. The
    // weather leg always re-runs: it re-requests location
    // permission (the OS dialog shows only while undetermined;
    // after a settings round-trip this is the recovery path)
    // and pulls the latest OpenWeather reading. The forecast
    // keeps its age gate — its 3-hour slots never change
    // faster, so quick app switches would waste calls.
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
  // RENDER
  // ==========================================================

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      {/* ====================================================
          FIXED NAVBAR
          ==================================================== */}

      <NavBar />

      {/* ====================================================
          DASHBOARD
          ==================================================== */}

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
        {/* ==================================================
            DASHBOARD HEADER
            ================================================== */}

        <View
          style={styles.headerCard}
        >
          <AppText
            variant="heading"
            style={styles.headerTitle}
          >
            {t("dashboard.home.title")}
          </AppText>

          <AppText
            variant="caption"
            style={styles.headerSubtitle}
          >
            {t("dashboard.home.subtitle")}
          </AppText>
        </View>

        {/* ==================================================
            STATUS BANNER (phone or device offline)
            ================================================== */}

        {showStatusBanner ? (
          <View
            style={styles.offlineBanner}
            accessibilityRole="text"
            accessibilityLabel={statusBannerTitle}
          >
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
          onCriticalReview={() =>
            router.push(Routes.ELECTRONICS)
          }
        />

        <SystemAdvisoryBanner
          advisory={primarySystemAdvisory}
          onAction={() =>
            router.push(Routes.ELECTRONICS)
          }
        />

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
          onPress={() =>
            router.push(Routes.ELECTRONICS)
          }
        />

        {/* ==================================================
            REAL-TIME MONITORING
            ================================================== */}

        <View
          style={styles.section}
        >
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.home.realtimeMonitoring")}
          </AppText>

          <View
            style={styles.monitorGrid}
          >
            {/* ==============================================
                BATTERY

                Source: Supabase

                ChartCard.tsx:
                - Circular battery gauge
                - Battery percentage
                - Time remaining
                - Battery status
                - DoD Safe / Unsafe
                ============================================== */}

            <View
              style={[
                styles.batteryCardContainer,
                focusedNode === "battery" &&
                  styles.highlightCard,
              ]}
            >
              <ChartCard
                type="battery"
                monitoring={monitoring}
                loading={loading}
              />
            </View>

            <View
              style={[
                styles.fullWidthCard,
                focusedNode === "load" &&
                  styles.highlightCard,
              ]}
            >
              <BatteryEnergyCard
                snapshot={batteryEnergy}
                evaluation={combinedRecommendation}
                liveNetLoadW={
                  energyProjection.liveNetLoadW
                }
                projectedDrainWh={
                  energyProjection.projectedDrainWh
                }
                remainingAfterLoadWh={
                  energyProjection.remainingAfterLoadWh
                }
                timeRemainingLabel={
                  energyTimeRemaining
                }
              />
            </View>

            {/* ==============================================
                BATTERY MONITORING

                ChartCard.tsx internally renders:
                - Voltage
                - Watt-hour
                - Load Now
                - Interior

                Only "voltage" is passed here because
                ChartCard.tsx uses it as the grouped
                Battery Monitoring card.
                ============================================== */}

            <View
              style={styles.fullWidthCard}
            >
              <ChartCard
                type="voltage"
                monitoring={monitoring}
                loading={loading}
              />
            </View>

            {/* ==============================================
                SOLAR MONITORING

                ChartCard.tsx internally renders:
                - Solar Timer
                - Solar Input
                - Solar Voltage
                - Solar Current
                - Total Energy
                - Solar Panel Temperature
                ============================================== */}

            <View
              style={[
                styles.fullWidthCard,
                focusedNode === "pv" &&
                  styles.highlightCard,
              ]}
            >
              <ChartCard
                type="solar"
                monitoring={monitoring}
                loading={loading}
              />
            </View>

            {/* ==============================================
                WEATHER

                Source: Open-Meteo API

                ChartCard.tsx renders:
                - Weather icon
                - City
                - Temperature
                - Weather condition
                ============================================== */}

            <View
              style={styles.fullWidthCard}
            >
              <ChartCard
                type="weather"
                monitoring={monitoring}
                weather={weather}
                weatherError={weatherError}
                loading={weatherLoading}
                forecast={forecast}
                forecastLoading={forecastLoading}
                forecastError={forecastError}
                onRefreshToday={refreshToday}
                todayRefreshing={todayRefreshing}
              />
            </View>
          </View>
        </View>

        {/* ==================================================
            RECENT ACTIVITY
            ================================================== */}

        <View
          style={styles.section}
        >
          <ActivityCard />
        </View>

        {/* ==================================================
            COPYRIGHT
            ================================================== */}

        <Copyright />
      </PullRefreshScroll>

      <ElectronicsModal
        visible={forcedElectronicsModalVisible}
        mode="forced"
        onClose={() =>
          setForcedElectronicsModalVisible(false)
        }
        onDone={handleForcedElectronicsDone}
        onCustomAdd={handleForcedCustomChange}
        onCustomUpdate={handleForcedCustomChange}
        onCustomDelete={handleForcedCustomChange}
        selectedElectronics={dashboardElectronics.map(
          (item) => ({
            id: item.id,
            name: item.name,
            watts: item.display,
            area: item.area,
            imageUrl: item.imageUrl ?? null,
          }),
        )}
        batteryState={recommendationBattery}
        deviceOnline={deviceOnline ?? false}
        reserveBlocked={
          energyProjection.exceedsUsableEnergy
        }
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
      backgroundColor:
        colors.background,
    },

  scrollContent: {
    paddingHorizontal:
      dashboardDimensions.horizontalPadding,
    paddingTop: 20,
    paddingBottom: 24,
  },

  headerCard: {
    backgroundColor:
      colors.glass.white,
    borderWidth: 3,
    borderColor:
      colors.cardBorder,
    borderRadius:
      dashboardDimensions.cardRadius,
    padding: 18,
    marginBottom: 18,
  },

  headerTitle: {
    color: colors.text,
    fontWeight: "700",
  },

  headerSubtitle: {
    color:
      colors.textSecondary,
    marginTop: 6,
  },

  offlineBanner: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor:
      colors.severity.elevated.bg,
    borderWidth: 2,
    borderColor:
      colors.severity.elevated.border,
    borderRadius:
      dashboardDimensions.cardRadius,
    padding: 12,
    marginBottom: 18,
  },

  offlineTextWrap: {
    flex: 1,
  },

  offlineTitle: {
    color:
      colors.severity.elevated.text,
    fontWeight: "700",
    fontSize: 14,
  },

  offlineSubtitle: {
    color:
      colors.severity.elevated.text,
    marginTop: 2,
  },

  section: {
    width: "100%",
    marginBottom:
      dashboardDimensions.sectionSpacing,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "700",
    marginBottom: 10,
  },

  monitorGrid: {
    width: "100%",
    flexDirection: "column",
    gap:
      dashboardDimensions.monitorGap,
  },

  /*
   * Battery occupies the complete row.
   *
   * ChartCard.tsx renders the battery gauge
   * as a complete-width monitoring card.
   */
  batteryCardContainer: {
    width: "100%",
  },

  /*
   * All remaining ChartCards are grouped cards
   * that occupy their complete available width.
   *
   * ChartCard.tsx handles the internal layout
   * of Battery Monitoring, Solar Monitoring,
   * Weather, and Temperature Monitoring.
   */
  fullWidthCard: {
    width: "100%",
  },

  highlightCard: {
    borderColor: colors.secondary,
    borderRadius: 18,
    borderWidth: 2,
    padding: 2,
  },
});

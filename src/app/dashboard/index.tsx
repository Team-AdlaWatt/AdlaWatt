import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  AppState,
  DeviceEventEmitter,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import ActivityCard from "@/components/ActivityCard";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import AcLoadCard from "@/components/dashboard/AcLoadCard";
import BatteryStatusCard from "@/components/dashboard/BatteryStatusCard";
import DeviceOfflineCard from "@/components/dashboard/DeviceOfflineCard";
import PowerHeadroomCard from "@/components/dashboard/PowerHeadroomCard";
import PvCard from "@/components/dashboard/PvCard";
import SystemAdvisoryBanner from "@/components/dashboard/SystemAdvisoryBanner";
import WeatherCard from "@/components/dashboard/WeatherCard";
import BatteryProtectionPanels from "@/components/recommendation/BatteryProtectionPanels";
import Copyright from "@/components/ui/Copyright";
import AppText from "@/components/ui/AppText";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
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
  runAtomicRefresh,
  TWO_SECONDS_MS,
} from "@/services/refreshCoordinator";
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
import { ELECTRONICS_REGISTRATION_COMPLETED_EVENT } from "@/services/electronicsEvents";
import {
  evaluateSelection,
} from "@/services/recommendationSelection";
import {
  deriveSystemAdvisories,
  getSystemFlowMetrics,
} from "@/services/systemFlow";
import { DashboardMedium } from "@/constants/dashboardMedium";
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

// Keep last-known weather across dashboard tab unmount/remount.
// Revalidation always runs in the background; rendered data is
// replaced only after a successful newer response arrives.
let persistedWeather: WeatherData | null = null;
let persistedForecast: ForecastResult | null =
  null;

// ============================================================
// DASHBOARD SCREEN
// ============================================================

export default function DashboardScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const router = useRouter();
  const screenPadding = useScreenPadding();
  const { width: windowWidth } = useWindowDimensions();
  const isTablet = windowWidth >= 640;

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );
  const scrollRef =
    useRef<ScrollViewInstance>(null);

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

  const isOnline =
    Boolean(deviceOnline) && !stale && dbReadingFresh;

  const [
    dashboardElectronics,
    setDashboardElectronics,
  ] = useState<ResolvedElectronics[]>([]);

  const { detected: unlistedLoadDetected } =
    useLoadDetection({
      loadW: monitoring?.current_load ?? null,
      lastSeenAt: monitoring?.last_seen ?? null,
      enabled:
        Boolean(deviceOnline) &&
        !stale,
      solarW: monitoring?.solar_input ?? 0,
    });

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
    const subscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      () => {
        void reloadDashboardElectronics();
      },
    );
    return () => subscription.remove();
  }, [reloadDashboardElectronics]);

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
        online: isOnline,
      }),
    [
      batteryEnergy.status,
      batteryEnergy.usableWh,
      isOnline,
      monitoring?.battery_level,
      monitoring?.current_load,
      monitoring?.solar_input,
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
    useState<WeatherData | null>(
      () => persistedWeather,
    );

  const [weatherLoading, setWeatherLoading] =
    useState(persistedWeather == null);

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
    useState<ForecastResult | null>(
      () => persistedForecast,
    );

  const [forecastLoading, setForecastLoading] =
    useState(persistedForecast == null);

  const [forecastError, setForecastError] =
    useState("");

  const hasLoadedForecast = useRef(
    persistedForecast != null,
  );

  const forecastRequestIdRef = useRef(0);

  const hasLoadedWeather = useRef(
    persistedWeather != null,
  );

  const weatherRequestIdRef = useRef(0);

  const screenMounted = useRef(true);

  const loadWeather = useCallback(
    async (options?: {
      fresh?: boolean;
      coordinates?: Coordinates;
    }) => {
      const requestId = ++weatherRequestIdRef.current;
      let loadingTimer: ReturnType<typeof setTimeout> | null = null;

      try {
        if (
          screenMounted.current &&
          !hasLoadedWeather.current
        ) {
          setWeatherLoading(true);
          loadingTimer = setTimeout(() => {
            if (
              screenMounted.current &&
              requestId === weatherRequestIdRef.current
            ) {
              setWeatherLoading(false);
            }
          }, TWO_SECONDS_MS);
        }

        const current = await getWeather(options);

        if (requestId !== weatherRequestIdRef.current) {
          return;
        }

        persistedWeather = current;
        hasLoadedWeather.current = true;
        lastAttemptFailedRef.current = false;

        if (!screenMounted.current) {
          return;
        }

        setWeather(current);
        setWeatherError(null);
      } catch (error) {
        if (requestId !== weatherRequestIdRef.current) {
          return;
        }

        console.warn(
          "Weather refresh failed:",
          error instanceof Error
            ? error.message
            : error,
        );

        lastAttemptFailedRef.current = true;

        if (!screenMounted.current) {
          return;
        }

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
        if (loadingTimer) clearTimeout(loadingTimer);
        lastFetchRef.current = Date.now();

        if (
          requestId === weatherRequestIdRef.current &&
          screenMounted.current
        ) {
          setWeatherLoading(false);
        }
      }
    },
    [],
  );

  const loadForecast = useCallback(
    async (coordinates?: Coordinates) => {
      const requestId = ++forecastRequestIdRef.current;
      let loadingTimer: ReturnType<typeof setTimeout> | null = null;

      try {
        if (
          screenMounted.current &&
          !hasLoadedForecast.current
        ) {
          setForecastLoading(true);
          loadingTimer = setTimeout(() => {
            if (
              screenMounted.current &&
              requestId === forecastRequestIdRef.current
            ) {
              setForecastLoading(false);
            }
          }, TWO_SECONDS_MS);
        }

        const fix =
          coordinates ??
          getLastKnownLocation() ??
          (await getCurrentCoordinates());

        const result = await getForecast(
          fix.lat,
          fix.lon
        );

        if (requestId !== forecastRequestIdRef.current) {
          return;
        }

        persistedForecast = result;
        hasLoadedForecast.current = true;

        void maybeScheduleLowSunAdvisory(
          result,
        ).catch(() => {});

        if (!screenMounted.current) {
          return;
        }

        setForecast(result);
        setForecastError("");
      } catch (error) {
        if (requestId !== forecastRequestIdRef.current) {
          return;
        }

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
        if (loadingTimer) clearTimeout(loadingTimer);

        if (
          requestId === forecastRequestIdRef.current &&
          screenMounted.current
        ) {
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
        const coordinates = fix;
        const weatherRequestId = ++weatherRequestIdRef.current;
        const forecastRequestId = ++forecastRequestIdRef.current;

        if (screenMounted.current) {
          if (!hasLoadedWeather.current) setWeatherLoading(true);
          if (!hasLoadedForecast.current) setForecastLoading(true);
        }

        await runAtomicRefresh<{
          weather: WeatherData;
          forecast: ForecastResult;
        }>(
          {
            weather: async () => {
              try {
                return await getWeather({
                  coordinates,
                });
              } catch (error) {
                console.warn(
                  "Weather refresh failed:",
                  error instanceof Error
                    ? error.message
                    : error,
                );
                throw error;
              }
            },
            forecast: async () => {
              try {
                return await getForecast(
                  coordinates.lat,
                  coordinates.lon,
                );
              } catch (error) {
                console.warn(
                  "Forecast refresh failed:",
                  error instanceof Error
                    ? error.message
                    : error,
                );
                throw error;
              }
            },
          },
          (patch) => {
            const weatherSucceeded =
              patch.weather != null;
            const forecastSucceeded =
              patch.forecast != null;

            if (
              patch.weather &&
              weatherRequestId === weatherRequestIdRef.current
            ) {
              persistedWeather = patch.weather;
              hasLoadedWeather.current = true;
              lastAttemptFailedRef.current = false;

              if (screenMounted.current) {
                setWeather(patch.weather);
                setWeatherError(null);
              }
            } else if (
              !weatherSucceeded &&
              weatherRequestId === weatherRequestIdRef.current &&
              !hasLoadedWeather.current &&
              screenMounted.current
            ) {
              lastAttemptFailedRef.current = true;
              setWeatherError({
                code: "unknown",
                message: "Weather unavailable.",
              });
            }

            if (
              patch.forecast &&
              forecastRequestId === forecastRequestIdRef.current
            ) {
              persistedForecast = patch.forecast;
              hasLoadedForecast.current = true;

              void maybeScheduleLowSunAdvisory(
                patch.forecast,
              ).catch(() => {});

              if (screenMounted.current) {
                setForecast(patch.forecast);
                setForecastError("");
              }
            } else if (
              !forecastSucceeded &&
              forecastRequestId === forecastRequestIdRef.current &&
              !hasLoadedForecast.current &&
              screenMounted.current
            ) {
              setForecastError(
                t("dashboard.home.forecastFailed"),
              );
            }

            if (screenMounted.current) {
              if (
                weatherRequestId === weatherRequestIdRef.current
              ) {
                setWeatherLoading(false);
              }
              if (
                forecastRequestId === forecastRequestIdRef.current
              ) {
                setForecastLoading(false);
              }
            }
          },
        );

        lastFetchRef.current = Date.now();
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
    let loadingTimer: ReturnType<typeof setTimeout> | null =
      setTimeout(() => {
        if (screenMounted.current) {
          setTodayRefreshing(false);
        }
      }, TWO_SECONDS_MS);

    try {
      await fetchFreshWeatherSession();
    } finally {
      if (loadingTimer) clearTimeout(loadingTimer);
      loadingTimer = null;
      todayInflightRef.current = false;

      if (screenMounted.current) {
        setTodayRefreshing(false);
      }
    }
  }, [fetchFreshWeatherSession]);

  const loadSession = useCallback(async () => {
    await Promise.allSettled([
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

    void (async () => {
      await fetchFreshWeatherSession();
    })();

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

  const batteryPct =
    typeof monitoring?.battery_level === "number" &&
    Number.isFinite(monitoring.battery_level)
      ? monitoring.battery_level
      : null;
  const isCutoff =
    isOnline &&
    batteryPct !== null &&
    batteryPct <= 20;
  const isEarlyWarning =
    isOnline &&
    batteryPct !== null &&
    batteryPct > 20 &&
    batteryPct <= 40;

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
        {/* TOP TITLE CARD */}
        <ScreenHeaderCard
          title={t("dashboard.home.title")}
          subtitle={t("dashboard.home.subtitle")}
        />

        {/* BATTERY CUTOFF WARNING (pulsing, red) */}
        {isCutoff && (
          <View style={[styles.warningBanner, styles.warningBannerCutoff]}>
            <Ionicons name="alert-circle-outline" size={20} color="#7F1D1D" />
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
            <Ionicons name="warning-outline" size={20} color="#92400E" />
            <View style={styles.warningTextWrap}>
              <AppText variant="body" style={styles.warningTitle}>
                {t("dashboard.home.earlyWarningTitle", { defaultValue: "Battery Low (30-40%)" })}
              </AppText>
              <AppText variant="caption" style={styles.warningSubtitle}>
                {t("dashboard.home.earlyWarningSubtitle", { defaultValue: "Safe limit reduced â€” add loads carefully." })}
              </AppText>
            </View>
          </View>
        )}

        {/* STATUS BANNER (phone or device offline) */}
        {showStatusBanner ? (
          <DeviceOfflineCard
            title={statusBannerTitle}
            subtitle={phoneOffline ? statusBannerSubtitle : null}
            rightLabel={deviceOffline ? lastSeenLabel : null}
          />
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

          <View
            style={[
              styles.metricRow,
              isTablet && styles.metricRowTablet,
            ]}
          >
            <PvCard
              monitoring={monitoring}
              online={isOnline}
              style={isTablet ? styles.metricHalfCard : undefined}
            />

            <BatteryStatusCard
              monitoring={monitoring}
              online={isOnline}
              usableWh={batteryEnergy.usableWh}
              cutoff={systemFlow.cutoff}
              warning={systemFlow.warning}
              style={isTablet ? styles.metricHalfCard : undefined}
            />

            <AcLoadCard
              monitoring={monitoring}
              online={isOnline}
              usableWh={batteryEnergy.usableWh}
              cutoff={systemFlow.cutoff}
              electronicsCount={dashboardElectronics.length}
              onView={() => {
                router.push(Routes.ELECTRONICS);
              }}
            />
          </View>
        </View>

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
        <View style={styles.section}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
            {t("dashboard.home.weatherMonitoring", {
              defaultValue: "Weather Monitoring",
            })}
          </AppText>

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
        </View>

        {/* RECENT ACTIVITY */}
        <View style={styles.section}>
          <ActivityCard />
        </View>

        {/* COPYRIGHT */}
        <Copyright />
      </PullRefreshScroll>

      </ScreenContainer2>
    );
  }

const dashboardDimensions = DashboardMedium.dashboard;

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

    quickActionTitle: {
      color: colors.text,
      fontWeight: "700",
    },

    quickActionSubtitle: {
      color: colors.textSecondary,
      fontSize: 12,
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
      minWidth: 0,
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
      flexDirection: "column",
      gap: dashboardDimensions.monitorGap,
    },

    metricRowTablet: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
    },

    metricHalfCard: {
      width: "auto",
      flexBasis: "48%",
      flexGrow: 1,
    },
  });



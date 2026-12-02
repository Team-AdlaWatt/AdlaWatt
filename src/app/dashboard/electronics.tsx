import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";

import ElectronicsModal from "@/components/forms/ElectronicsModal";
import ElectronicsStatusBox from "@/components/forms/ElectronicsStatusBox";
import { electronicsCardGrid } from "@/components/forms/electronicsCard";
import BatteryProtectionPanels from "@/components/recommendation/BatteryProtectionPanels";
import RecommendationResultPanel from "@/components/recommendation/RecommendationResultPanel";
import SystemAdvisoryBanner from "@/components/dashboard/SystemAdvisoryBanner";
import Copyright from "@/components/ui/Copyright";
import EmptyState from "@/components/ui/EmptyState";
import NavBar from "@/components/layout/Navbar";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import AppText from "@/components/ui/AppText";
import { SlidingToggle } from "@/components/ui/SlidingToggle";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";

import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";
import { Radius } from "@/constants/theme";
import { Control, Touch, useScreenPadding } from "@/constants/sizing";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { useLoadDetection } from "@/hooks/useLoadDetection";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import { useMonitoringContext } from "@/context/MonitoringContext";

import type { BatteryStateInput } from "@/services/recommendation";
import { computeBatteryEnergy } from "@/services/batteryEnergy";
import { deriveProtectionState } from "@/services/batteryProtection";
import { evaluateSelection } from "@/services/recommendationSelection";
import {
  deriveSystemAdvisories,
  getSystemFlowMetrics,
} from "@/services/systemFlow";
import { logPower } from "@/services/activityLogService";
import { fetchSelectedElectronics } from "@/services/electronicsService";
import { prefetchElectronicsPhotos } from "@/services/electronicsPhotoService";

type SafetyFilter =
  | "All"
  | "Safe"
  | "Careful"
  | "Not Advisable";

type ElectronicsStatus =
  | "advisable"
  | "care"
  | "notAdvisable";

type SelectedElectronics = {
  id: string;
  name: string;
  watts: string;
  area: string;
  imageUrl?: string | null;
};

const FILTER_STATUS: Record<
  Exclude<SafetyFilter, "All">,
  ElectronicsStatus
> = {
  Safe: "advisable",
  Careful: "care",
  "Not Advisable": "notAdvisable",
};

const TOGGLE_META: Record<
  SafetyFilter,
  {
    labelKey: string;
    tone: "primary" | "warning" | "error";
    accessibilityKey: string;
  }
> = {
  All: {
    labelKey: "dashboard.electronics.filterAll",
    tone: "primary",
    accessibilityKey: "dashboard.electronics.showAll",
  },
  Safe: {
    labelKey: "dashboard.electronics.filterSafe",
    tone: "primary",
    accessibilityKey: "dashboard.electronics.showSafe",
  },
  Careful: {
    labelKey: "dashboard.electronics.filterCareful",
    tone: "warning",
    accessibilityKey: "dashboard.electronics.showCareful",
  },
  "Not Advisable": {
    labelKey: "dashboard.electronics.filterNotAdvisable",
    tone: "error",
    accessibilityKey: "dashboard.electronics.showNotAdvisable",
  },
};

export default function ElectronicsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const screenPadding = useScreenPadding();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToTop = useScrollToTopController(scrollRef);

  const {
    monitoring,
    stale,
    connectionStatus,
    deviceOnline,
    dbReadingFresh,
    refresh: refreshMonitoring,
  } = useMonitoringContext();

  const [electronicsRefreshing, setElectronicsRefreshing] =
    useState(false);

  const [electronicsModalVisible, setElectronicsModalVisible] =
    useState(false);

  const [selectedElectronics, setSelectedElectronics] =
    useState<SelectedElectronics[]>([]);

  const [safetyFilter, setSafetyFilter] =
    useState<SafetyFilter>("All");

  const [selectionBlocked, setSelectionBlocked] =
    useState(false);
  const [selectionBlockedReason, setSelectionBlockedReason] =
    useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      void refreshMonitoring();
    }, 15000);

    return () => clearInterval(interval);
  }, [refreshMonitoring]);

  const [unlistedLoadDetected, setUnlistedLoadDetected] =
    useState(false);

  const previousLoadWRef = useRef<number | null>(null);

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
                monitoring.dod_status ?? undefined,
              currentLoadW:
                monitoring.current_load ?? undefined,
            }
          : null,
      [monitoring],
    );

  const combinedRecommendation = useMemo(
    () =>
      evaluateSelection(
        recommendationBattery,
        selectedElectronics.map((item) => ({
          id: item.id,
          name: item.name,
          watts: item.watts,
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
          alternativesLimit: 0,
        },
      ),
    [
      recommendationBattery,
      selectedElectronics,
      deviceOnline,
      dbReadingFresh,
    ],
  );

  const isCutoff = combinedRecommendation.status === "blocked";

  const isOnline = Boolean(deviceOnline) && !stale;

  // ==========================================================
  // STATUS HELPERS
  // ==========================================================

  const statusMeta = useCallback(
    (
      status: ElectronicsStatus,
      t: (key: string, options?: Record<string, unknown>) => string,
    ) => {
      switch (status) {
        case "advisable":
          return {
            label: t("dashboard.electronics.statusAdvisable", {
              defaultValue: "Safe",
            }),
            tone: "primary" as const,
          };
        case "care":
          return {
            label: t("dashboard.electronics.statusCare", {
              defaultValue: "Caution",
            }),
            tone: "warning" as const,
          };
        case "notAdvisable":
          return {
            label: t("dashboard.electronics.statusNotAdvisable", {
              defaultValue: "Blocked",
            }),
            tone: "error" as const,
          };
        default:
          return {
            label: status,
            tone: "primary" as const,
          };
      }
    },
    [t],
  );

  const getToneColor = useCallback(
    (colors: AppColors, tone: string) => {
      switch (tone) {
        case "primary":
          return colors.primary;
        case "warning":
          return colors.warning;
        case "error":
          return colors.error;
        default:
          return colors.primary;
      }
    },
    [],
  );

  const getToggleColor = useCallback(
    (colors: AppColors, tone: string) => {
      switch (tone) {
        case "primary":
          return colors.primary;
        case "warning":
          return colors.warning;
        case "error":
          return colors.error;
        default:
          return colors.primary;
      }
    },
    [],
  );

  const defaultImage =
    CATALOG_IMAGES["default"] ?? null;

  const loadSelectedElectronics = useCallback(async () => {
    try {
      const items = await fetchSelectedElectronics();
      const mapped: SelectedElectronics[] = items.map((item) => ({
        id: item.id,
        name: item.name,
        watts: item.watts,
        area: item.area,
        imageUrl: item.imageUrl ?? null,
      }));
      setSelectedElectronics(mapped);
    } catch {
      setSelectedElectronics([]);
    }
  }, []);

  const getElectronicsStatus = useCallback(
    (electronics: SelectedElectronics) => {
      const evaluation = evaluateSelection(
        recommendationBattery,
        [
          {
            id: electronics.id,
            name: electronics.name,
            watts: electronics.watts,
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

      if (evaluation.verdict === "notRecommended") {
        return "notAdvisable";
      }

      if (evaluation.verdict === "care") {
        return "care";
      }

      return "advisable";
    },
    [
      recommendationBattery,
      deviceOnline,
      dbReadingFresh,
    ],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<ElectronicsStatus, number> = {
      advisable: 0,
      care: 0,
      notAdvisable: 0,
    };

    for (const electronics of selectedElectronics) {
      counts[getElectronicsStatus(electronics)] += 1;
    }

    return counts;
  }, [selectedElectronics, getElectronicsStatus]);

  const visibleFilters = useMemo<SafetyFilter[]>(() => {
    if (selectedElectronics.length === 0) {
      return [
        "All",
        "Safe",
        "Careful",
        "Not Advisable",
      ];
    }

    const ordered: Exclude<SafetyFilter, "All">[] = [
      "Safe",
      "Careful",
      "Not Advisable",
    ];

    const withContent = ordered.filter(
      (filter) =>
        statusCounts[FILTER_STATUS[filter]] > 0,
    );

    return ["All", ...withContent];
  }, [selectedElectronics.length, statusCounts]);

  const effectiveFilter =
    visibleFilters.includes(safetyFilter)
      ? safetyFilter
      : "All";

  useEffect(() => {
    if (!visibleFilters.includes(safetyFilter)) {
      setSafetyFilter("All");
    }
  }, [visibleFilters, safetyFilter]);

  const filteredElectronics = useMemo(
    () =>
      selectedElectronics.filter((electronics) => {
        if (effectiveFilter === "All") {
          return true;
        }

        return (
          getElectronicsStatus(electronics) ===
          FILTER_STATUS[effectiveFilter]
        );
      }),
    [effectiveFilter, getElectronicsStatus, selectedElectronics],
  );

  const pluggedPreview = selectedElectronics.slice(0, 5);
  const remainingPlugged =
    selectedElectronics.length - pluggedPreview.length;

  const {
    refreshing: tableRefreshing,
    onRefresh: onTableRefresh,
  } = useTableRealtimeRefresh();

  const handleElectronicsDone = useCallback(() => {
    void loadSelectedElectronics();
    setElectronicsModalVisible(false);
  }, [loadSelectedElectronics]);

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
        refreshing={
          electronicsRefreshing || tableRefreshing
        }
        onRefresh={async () => {
          setElectronicsRefreshing(true);
          await Promise.all([
            refreshMonitoring(),
            loadSelectedElectronics(),
          ]);
          setElectronicsRefreshing(false);
        }}
        refreshLabel={t(
          "dashboard.common.pullToRefresh",
        )}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* HEADER */}
        <View style={styles.card}>
          <AppText
            variant="heading"
            style={styles.title}
          >
            {t("dashboard.electronics.title")}
          </AppText>

          <AppText
            variant="caption"
            style={styles.subtitle}
          >
            {t("dashboard.electronics.subtitle")}
          </AppText>

          {/* WHAT CAN I RUN NOW BANNER */}
          <View style={styles.canRunBanner}>
            <View style={styles.canRunLeft}>
              <AppText
                variant="body"
                style={styles.canRunTitle}
              >
                {t("dashboard.electronics.canRunTitle")}
              </AppText>
              <AppText
                variant="caption"
                style={styles.canRunSubtitle}
              >
                {isCutoff
                  ? t("dashboard.electronics.canRunCutoff", {
                      defaultValue:
                        "Battery at reserve cutoff — no loads can be added.",
                    })
                  : combinedRecommendation.status === "blocked"
                    ? t("dashboard.electronics.canRunBlocked", {
                        defaultValue:
                          "System cannot safely add new loads right now.",
                      })
                    : t("dashboard.electronics.canRunAvailable", {
                        defaultValue:
                          "System can safely add new loads.",
                      })}
              </AppText>
            </View>
            <View style={styles.canRunRight}>
              <AppText
                variant="body"
                style={[
                  styles.canRunStatus,
                  {
                    color: isCutoff
                      ? colors.error
                      : combinedRecommendation.status ===
                          "blocked"
                        ? colors.warning
                        : colors.success,
                  },
                ]}
              >
                {isCutoff
                  ? t("dashboard.electronics.statusCutoff", {
                      defaultValue: "CUTOFF",
                    })
                  : combinedRecommendation.status ===
                      "blocked"
                    ? t("dashboard.electronics.statusBlocked", {
                        defaultValue: "BLOCKED",
                      })
                    : t("dashboard.electronics.statusAvailable", {
                        defaultValue: "AVAILABLE",
                      })}
              </AppText>
            </View>
          </View>
        </View>

        {/* CURRENTLY PLUGGED IN */}
        <View style={styles.pluggedCard}>
          <View style={styles.pluggedHeader}>
            <Ionicons
              name="power-outline"
              size={Touch.iconCompact}
              color={colors.primary}
            />
            <AppText
              variant="body"
              style={styles.pluggedTitle}
            >
              {t("dashboard.electronics.pluggedIn")}
            </AppText>
            <View style={styles.pluggedCount}>
              <AppText
                variant="caption"
                style={styles.pluggedCountText}
              >
                {selectedElectronics.length}
              </AppText>
            </View>
          </View>

          {selectedElectronics.length === 0 ? (
            <AppText
              variant="caption"
              style={styles.pluggedEmpty}
            >
              {t("dashboard.electronics.pluggedEmpty")}
            </AppText>
          ) : (
            <>
              {pluggedPreview.map((electronics) => {
                const meta = statusMeta(
                  getElectronicsStatus(electronics),
                  t,
                );
                const toneColor = getToneColor(
                  colors,
                  meta.tone,
                );
                const imageSource =
                  electronics.imageUrl
                    ? { uri: electronics.imageUrl }
                    : (CATALOG_IMAGES[electronics.id] ??
                      defaultImage);

                return (
                  <View
                    key={electronics.id}
                    style={styles.pluggedRow}
                  >
                    <Image
                      source={imageSource}
                      style={styles.pluggedImage}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                    />

                    <View style={styles.pluggedText}>
                      <AppText
                        variant="caption"
                        numberOfLines={1}
                        style={styles.pluggedName}
                      >
                        {electronics.name}
                      </AppText>

                      <AppText
                        variant="caption"
                        style={styles.pluggedWatts}
                      >
                        {electronics.watts}
                      </AppText>
                    </View>

                    <View
                      style={[
                        styles.pluggedBadge,
                        { backgroundColor: toneColor },
                      ]}
                    >
                      <AppText
                        variant="caption"
                        style={[
                          styles.pluggedBadgeText,
                          {
                            color:
                              meta.tone === "care"
                                ? colors.text
                                : colors.onPrimary,
                          },
                        ]}
                      >
                        {meta.label}
                      </AppText>
                    </View>

                    <Pressable
                      onPress={() => {
                        setElectronicsModalVisible(true);
                      }}
                      style={styles.unplugButton}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={colors.error}
                      />
                    </Pressable>
                  </View>
                );
              })}
              {remainingPlugged > 0 ? (
                <AppText
                  variant="caption"
                  style={styles.pluggedEmpty}
                >
                  {t("dashboard.electronics.pluggedMore", {
                    count: remainingPlugged,
                  })}
                </AppText>
              ) : null}
            </>
          )}
        </View>

        {/* ADD ELECTRONICS BUTTON */}
        <Pressable
          onPress={() =>
            setElectronicsModalVisible(true)
          }
          style={({ pressed }) => [
            styles.addButton,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={t(
            "dashboard.electronics.selectElectronics",
          )}
        >
          <Ionicons
            name="add-outline"
            size={18}
            color={colors.onPrimary}
          />

          <AppText
            variant="caption"
            style={styles.addButtonText}
          >
            {t("dashboard.electronics.selectElectronics")}
          </AppText>
        </Pressable>

        {/* SAFETY FILTER */}
        <SlidingToggle
          value={effectiveFilter}
          onChange={setSafetyFilter}
          style={styles.statusToggleColors}
          options={visibleFilters.map((filter) => {
            const meta = TOGGLE_META[filter];

            return {
              value: filter,
              label: t(meta.labelKey),
              activeColor: getToggleColor(
                colors,
                meta.tone,
              ),
              activeInk:
                filter === "Careful"
                  ? colors.text
                  : undefined,
              accessibilityLabel: t(
                meta.accessibilityKey,
              ),
            };
          })}
        />

        {/* ELECTRONICS CATALOG GRID */}
        {filteredElectronics.length === 0 ? (
          <EmptyState
            style={styles.emptyState}
            title={
              selectedElectronics.length === 0
                ? t("dashboard.electronics.emptyTitle")
                : effectiveFilter === "All"
                  ? t("dashboard.electronics.emptyTitle")
                  : effectiveFilter === "Safe"
                    ? t(
                        "dashboard.electronics.emptySafeTitle",
                      )
                    : effectiveFilter === "Careful"
                      ? t(
                          "dashboard.electronics.emptyCareTitle",
                        )
                      : t(
                          "dashboard.electronics.emptyNotAdvisableTitle",
                        )
            }
            description={
              selectedElectronics.length === 0
                ? t(
                    "dashboard.electronics.emptyDescription",
                  )
                : t(
                    "dashboard.electronics.emptyFilterDescription",
                  )
            }
            icon={
              selectedElectronics.length === 0
                ? "cube-outline"
                : effectiveFilter === "Safe"
                  ? "checkmark-circle-outline"
                  : effectiveFilter === "Careful"
                    ? "warning-outline"
                    : "alert-circle-outline"
            }
          />
        ) : (
          <View
            style={[
              electronicsCardGrid,
              { marginTop: 16 },
            ]}
          >
            {filteredElectronics.map((electronics) => {
              const meta = statusMeta(
                getElectronicsStatus(electronics),
                t,
              );

              return (
                <ElectronicsStatusBox
                  key={electronics.id}
                  name={electronics.name}
                  wattage={electronics.watts}
                  status={meta.label}
                  statusTone={
  meta.tone === "primary" ? "ok" : meta.tone === "warning" ? "care" : "not"
}
                  imageSource={
                    electronics.imageUrl
                      ? { uri: electronics.imageUrl }
                      : (CATALOG_IMAGES[
                          electronics.id
                        ] ?? undefined)
                  }
                />
              );
            })}
          </View>
        )}

        <Copyright />
      </PullRefreshScroll>

      <ElectronicsModal
        visible={electronicsModalVisible}
        mode={
          unlistedLoadDetected
            ? "forced"
            : "standard"
        }
        onClose={() =>
          setElectronicsModalVisible(false)
        }
        onSave={() => {
          void loadSelectedElectronics();
        }}
        onDone={() => {
          void loadSelectedElectronics();
        }}
        onCustomAdd={() => {
          void loadSelectedElectronics();
        }}
        onCustomUpdate={() => {
          void loadSelectedElectronics();
        }}
        onCustomDelete={() => {
          void loadSelectedElectronics();
        }}
        selectedElectronics={selectedElectronics}
        selectionBlocked={selectionBlocked}
        blockedReason={selectionBlockedReason}
        batteryState={recommendationBattery}
        deviceOnline={deviceOnline ?? false}
        reserveBlocked={isCutoff}
      />
    </ScreenContainer2>
  );
}

const dimensions = {
  radius: 16,
  borderWidth: 3,
  gap: 10,
};

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      paddingTop: 16,
      paddingBottom: 24,
    },

    card: {
      backgroundColor: colors.glass.white,
      borderWidth: dimensions.borderWidth,
      borderColor: colors.cardBorder,
      borderRadius: dimensions.radius,
      padding: 18,
      marginBottom: 16,
    },

    title: {
      color: colors.text,
      fontWeight: "700",
    },

    subtitle: {
      color: colors.textSecondary,
      marginTop: 6,
    },

    canRunBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.glass.white,
      borderWidth: 2,
      borderColor: colors.cardBorder,
      borderRadius: dimensions.radius,
      padding: 16,
      marginTop: 12,
      marginBottom: 16,
    },

    canRunLeft: {
      flex: 1,
    },

    canRunTitle: {
      color: colors.text,
      fontWeight: "800",
      fontSize: 16,
    },

    canRunSubtitle: {
      color: colors.textSecondary,
      marginTop: 4,
      fontSize: 13,
    },

    canRunRight: {
      alignItems: "flex-end",
    },

    canRunStatus: {
      fontWeight: "800",
      fontSize: 14,
      textTransform: "uppercase",
    },

    pluggedCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: dimensions.radius,
      borderWidth: 1,
      gap: 10,
      marginBottom: 12,
      padding: 14,
      width: "100%",
    },

    pluggedHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: 8,
    },

    pluggedTitle: {
      color: colors.text,
      flex: 1,
      fontWeight: "700",
    },

    pluggedCount: {
      alignItems: "center",
      backgroundColor: colors.primaryWash,
      borderRadius: 999,
      justifyContent: "center",
      minWidth: 26,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },

    pluggedCountText: {
      color: colors.primary,
      fontWeight: "700",
    },

    pluggedEmpty: {
      color: colors.textSecondary,
    },

    pluggedRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
      minHeight: Touch.target,
    },

    pluggedImage: {
      height: 30,
      width: 30,
    },

    pluggedText: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },

    pluggedName: {
      color: colors.text,
      fontWeight: "700",
    },

    pluggedWatts: {
      color: colors.textSecondary,
      fontSize: 12,
    },

    pluggedBadge: {
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },

    pluggedBadgeText: {
      fontSize: 11,
      fontWeight: "700",
    },

    unplugButton: {
      padding: 4,
    },

    addButton: {
      alignItems: "center",
      backgroundColor: colors.primary,
      borderRadius: 14,
      flexDirection: "row",
      gap: 4,
      justifyContent: "center",
      marginBottom: dimensions.gap,
      minHeight: Control.button,
      paddingHorizontal: 12,
      width: "100%",
    },

    addButtonText: {
      color: colors.onPrimary,
      fontWeight: "700",
    },

    pressed: {
      opacity: 0.7,
    },

    emptyState: {
      height: undefined,
      marginTop: 16,
      minHeight: 200,
      width: "100%",
    },

    statusToggleColors: {
      alignSelf: "center",
      backgroundColor: colors.glass.white,
      borderColor: colors.border,
      borderRadius: Radius.md,
      marginBottom: 4,
      marginTop: 4,
      maxWidth: 420,
      width: "100%",
    },
  });




import { Ionicons } from "@expo/vector-icons";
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

import ElectronicsModal from "@/components/forms/ElectronicsModal";
import ElectronicsStatusBox from "@/components/forms/ElectronicsStatusBox";
import {
  electronicsCardGrid,
} from "@/components/forms/electronicsCard";
import Copyright from "@/components/ui/Copyright";
import NavBar from "@/components/layout/Navbar";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import BatteryProtectionPanels from "@/components/recommendation/BatteryProtectionPanels";
import PowerHeadroomCard from "@/components/dashboard/PowerHeadroomCard";
import SystemAdvisoryBanner from "@/components/dashboard/SystemAdvisoryBanner";
import ElectronicsReviewModal, {
  type ReviewItem,
} from "@/components/recommendation/ElectronicsReviewModal";
import RecommendationResultPanel from "@/components/recommendation/RecommendationResultPanel";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import AppText from "@/components/ui/AppText";
import { useTranslation } from "react-i18next";
import { DropdownModal, RadioOptionRow } from "@/components/ui/DropdownModal";
import EmptyState from "@/components/ui/EmptyState";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";

import { Colors } from "@/constants/colors";
import {
  CATALOG_IMAGES,
  CUSTOM_AREA,
} from "@/constants/electronicsCatalog";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { useLoadDetection } from "@/hooks/useLoadDetection";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import {
  Radius,
} from "@/constants/theme";
import { Control, Touch, useScreenPadding } from "@/constants/sizing";
import {
  SlidingToggle,
} from "@/components/ui/SlidingToggle";
import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import {
  prefetchElectronicsPhotos,
} from "@/services/electronicsPhotoService";
import {
  type BatteryStateInput,
} from "@/services/recommendation";
import {
  computeBatteryEnergy,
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
} from "@/services/systemFlow";
import { logPower } from "@/services/activityLogService";
import { useMonitoringContext } from "@/context/MonitoringContext";

type PowerLevel =
  | "All"
  | "Highest"
  | "Moderate"
  | "Low";

type Area =
  | "All Areas"
  | "General"
  | "Living Area"
  | "Bedroom"
  | "Kitchen Area"
  | "Work/Study Area"
  | "Bathroom Area"
  | "Custom";

type SelectedElectronics = {
  id: string;
  name: string;
  watts: string;
  area: string;
  imageUrl?: string | null;
};

type StatusFilter =
  | "Advisable"
  | "Caution"
  | "notAdvisable";

type ElectronicsStatus =
  | "advisable"
  | "care"
  | "notAdvisable";

const STATUS_FOR_FILTER: Record<
  StatusFilter,
  ElectronicsStatus
> = {
  Advisable: "advisable",
  Caution: "care",
  notAdvisable: "notAdvisable",
};

const TOGGLE_META_BASE: {
  filter: StatusFilter;
  label: string;
  tone: "primary" | "warning" | "error";
  accessibilityLabel: string;
}[] = [
  {
    filter: "Advisable",
    label: "Advisable",
    tone: "primary",
    accessibilityLabel:
      "Show advisable electronics",
  },
  {
    filter: "Caution",
    label: "Caution",
    tone: "warning",
    accessibilityLabel:
      "Show electronics to use with care",
  },
  {
    filter: "notAdvisable",
    label: "Not Advisable",
    tone: "error",
    accessibilityLabel:
      "Show not advisable electronics",
  },
];

const getToggleColor = (
  colors: AppColors,
  tone: "primary" | "warning" | "error",
) =>
  tone === "warning"
    ? colors.warning
    : tone === "error"
      ? colors.error
      : colors.primary;

const statusMeta = (
  status: ElectronicsStatus,
) => {

  if (
    status === "care"
  ) {

    return {
      label: "Use with care",
      tone: "care" as const,
    };
  }

  if (
    status === "notAdvisable"
  ) {

    return {
      label: "Not advisable",
      tone: "not" as const,
    };
  }

  return {
    label: "OK to use",
    tone: "ok" as const,
  };
};

/*
 * UI area names (resolved areas already use these names —
 * catalog uiArea values and CUSTOM_AREA).
 */
const areaMap: Record<
  Exclude<Area, "All Areas">,
  string
> = {
  General: "General",
  "Living Area": "Living Area",
  Bedroom: "Bedroom",
  "Kitchen Area": "Kitchen Area",
  "Work/Study Area": "Work/Study Area",
  "Bathroom Area": "Bathroom Area",
  Custom: CUSTOM_AREA,
};

export default function ElectronicsScreen() {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("Advisable");

  const colors = useAppColors();

  // Responsive gutter: 16/20/24 by phone width (UI-STANDARDS.md).
  const screenPadding = useScreenPadding();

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
    refresh: refreshMonitoring,
    deviceOnline,
    dbReadingFresh,
  } = useMonitoringContext();

  const [
    selectedElectronics,
    setSelectedElectronics,
  ] = useState<SelectedElectronics[]>([]);

  const [
    electronicsModalVisible,
    setElectronicsModalVisible,
  ] = useState(false);

  const [
    reviewModalVisible,
    setReviewModalVisible,
  ] = useState(false);

  const [powerFilter, setPowerFilter] =
    useState<PowerLevel>("All");

  const [areaFilter, setAreaFilter] =
    useState<Area>("All Areas");

  const [
    powerModalVisible,
    setPowerModalVisible,
  ] = useState(false);

  const [
    areaModalVisible,
    setAreaModalVisible,
  ] = useState(false);

  const loadSelectedElectronics = useCallback(async () => {
    try {
      const { fetchSelectedElectronics } = await import(
        "@/services/electronicsService"
      );
      const resolved = await fetchSelectedElectronics();

      setSelectedElectronics(
        resolved.map((item) => ({
          id: item.id,
          name: item.name,
          watts: item.display,
          area: item.area,
          imageUrl: item.imageUrl ?? null,
        })),
      );

      prefetchElectronicsPhotos(
        resolved.map((item) => item.imageUrl),
      );

      return;
    } catch {
      // Fall back to legacy direct query below.
    }

    const user = await getAuthenticatedUserSafe();

    if (!user) {
      setSelectedElectronics([]);
      return;
    }

    const { data, error } = await supabase
      .from("electronics")
      .select(
        "app_id, electronics_name, type, catalog_key, wattage_min, wattage_max, selection, image_url",
      )
      .eq("user_id", user.id)
      .order("electronics_name");

    if (error) {
      console.error(
        "Failed to load selected electronics:",
        error.message,
      );
      return;
    }

    const { CATALOG_BY_KEY } = await import(
      "@/constants/electronicsCatalog"
    );

    const mappedElectronics = (data ?? [])
      .filter(
        (item) =>
          typeof item.catalog_key === "string" ||
          (item.type === "custom" &&
            item.selection === true),
      )
      .map((item) => {
        if (
          typeof item.catalog_key === "string"
        ) {
          const catalog =
            CATALOG_BY_KEY.get(item.catalog_key);

          if (catalog) {
            return {
              id: catalog.key,
              name: catalog.name,
              watts: catalog.display,
              area: catalog.uiArea,
            };
          }
        }

        const minWatts = Number(item.wattage_min);
        const maxWatts = Number(item.wattage_max);

        const watts =
          Number.isFinite(minWatts) &&
          Number.isFinite(maxWatts) &&
          minWatts > 0 &&
          maxWatts >= minWatts
            ? `${minWatts}-${maxWatts}W`
            : "";

        return {
          id: String(item.app_id),
          name: String(item.electronics_name),
          watts,
          area: CUSTOM_AREA,
          imageUrl:
            typeof item.image_url === "string"
              ? item.image_url
              : null,
        };
      });

    setSelectedElectronics(mappedElectronics);

    prefetchElectronicsPhotos(
      (data ?? []).map((item) =>
        typeof item.image_url === "string"
          ? item.image_url
          : null,
      ),
    );
  }, []);

  useTableRealtimeRefresh({
    table: "electronics",
    topic: "dashboard-electronics",
    onRefresh: loadSelectedElectronics,
  });

  const handleElectronicsSave = async () => {
    await loadSelectedElectronics();
  };

  // Pull-to-refresh: electronics list plus the monitoring row
  // behind the status badges. No cooldown — the shared hook
  // collapses repeat pulls into one fetch.
  const loadElectronicsSession = useCallback(async () => {
    await Promise.all([
      refreshMonitoring(),
      loadSelectedElectronics(),
    ]);
  }, [refreshMonitoring, loadSelectedElectronics]);

  const {
    refreshing: electronicsRefreshing,
    onRefresh: onElectronicsRefresh,
  } = usePullToRefresh(loadElectronicsSession);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount fetch is the effect's purpose
    loadSelectedElectronics();
  }, [loadSelectedElectronics]);

  const recommendationBattery =
    useMemo<BatteryStateInput | null>(() => {
      if (!monitoring) {
        return null;
      }

      return {
        soc: monitoring.battery_level ?? 0,
        voltage: monitoring.voltage ?? 0,
        remainingWh:
          monitoring.watt_hours ?? 0,
        dod:
          monitoring.dod_status ?? undefined,
        currentLoadW:
          monitoring.current_load ?? undefined,
      };
    }, [monitoring]);

  const combinedRecommendation = useMemo(
    () =>
      evaluateSelection(
        recommendationBattery,
        selectedElectronics.map((item) => ({
          id: item.id,
          name: item.name,
          watts: item.watts,
          area: item.area,
          imageKey: CATALOG_IMAGES[item.id]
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
      selectedElectronics,
      deviceOnline,
      dbReadingFresh,
    ],
  );

  const handleUnlistedLoadConfirmed = useCallback(() => {
    setElectronicsModalVisible(true);
  }, []);

  const { detected: unlistedLoadDetected } =
    useLoadDetection({
      loadW: monitoring?.current_load ?? null,
      lastSeenAt: monitoring?.last_seen ?? null,
      enabled:
        Boolean(deviceOnline) &&
        dbReadingFresh &&
        !electronicsModalVisible,
      onConfirmed: handleUnlistedLoadConfirmed,
    });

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

  const systemFlow = useMemo(
    () =>
      getSystemFlowMetrics({
        soc: monitoring?.battery_level,
        loadW: monitoring?.current_load,
        solarW: monitoring?.solar_input,
        usableWh: batteryEnergy.usableWh,
        energyStatus: batteryEnergy.status,
        online:
          Boolean(deviceOnline) && dbReadingFresh,
      }),
    [
      batteryEnergy.status,
      batteryEnergy.usableWh,
      dbReadingFresh,
      deviceOnline,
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
    const deltaW = Math.max(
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

  const selectionBlocked =
    batteryProtection.level === "warning" ||
    batteryProtection.level === "critical";

  const selectionBlockedReason = t(
    "batteryProtection.blocked",
  );

  const handlePowerFilter = (
    filter: PowerLevel,
  ) => {
    setPowerFilter(filter);
    setPowerModalVisible(false);
  };

  const handleAreaFilter = (filter: Area) => {
    setAreaFilter(filter);
    setAreaModalVisible(false);
  };

  const getElectronicsStatus = useCallback(
    (
      electronics: SelectedElectronics,
    ): ElectronicsStatus => {
      const evaluation = evaluateSelection(
        recommendationBattery,
        [
          {
            id: electronics.id,
            name: electronics.name,
            watts: electronics.watts,
            area: electronics.area,
            imageKey: CATALOG_IMAGES[
              electronics.id
            ]
              ? electronics.id
              : null,
            imageUrl:
              electronics.imageUrl ?? null,
          },
        ],
        {
          deviceOnline: deviceOnline ?? false,
          readingFresh: dbReadingFresh,
          alternativesLimit: 0,
        },
      );

      if (
        evaluation.verdict ===
        "notRecommended"
      ) {

        return "notAdvisable";
      }

      if (
        evaluation.verdict ===
        "care"
      ) {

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

  const reviewItems = useMemo<ReviewItem[]>(
    () =>
      selectedElectronics.map((electronics) => ({
        id: electronics.id,
        name: electronics.name,
        watts: electronics.watts,
        status: statusMeta(
          getElectronicsStatus(electronics),
        ).label,
      })),
    [selectedElectronics, getElectronicsStatus],
  );

  // ==========================================================
  // CONTENT-AWARE STATUS SEGMENTS
  //
  // Only segments holding electronics render; the selection
  // follows the first non-empty segment in
  // Caution → Advisable → Not Advisable order (Not Advisable
  // is the last-resort fallback). An empty electronics list
  // keeps all three segments on Advisable.
  // ==========================================================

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

  const visibleStatusFilters = useMemo<StatusFilter[]>(() => {
    if (selectedElectronics.length === 0) {
      return ["Advisable", "Caution", "notAdvisable"];
    }

    const ordered: StatusFilter[] = [
      "Caution",
      "Advisable",
      "notAdvisable",
    ];

    const visible = ordered.filter(
      (filter) =>
        statusCounts[STATUS_FOR_FILTER[filter]] > 0,
    );

    // Unreachable (every electronics has a status), but a
    // zero-option toggle would break the pill math.
    return visible.length > 0
      ? visible
      : (["Advisable", "Caution", "notAdvisable"] as StatusFilter[]);
  }, [selectedElectronics.length, statusCounts]);

  // Effective selection for this render (covers first paint
  // before the canonical sync below commits).
  const effectiveStatusFilter =
    visibleStatusFilters.includes(statusFilter)
      ? statusFilter
      : (visibleStatusFilters[0] ?? "Advisable");

  // Keep the stored selection canonical: when counts shift
  // (add/archive/delete/battery verdict change) and empty
  // the active segment, glide to the next visible one.
  useEffect(() => {
    if (!visibleStatusFilters.includes(statusFilter)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- glide selection to next visible segment
      setStatusFilter(
        visibleStatusFilters[0] ?? "Advisable",
      );
    }
  }, [visibleStatusFilters, statusFilter]);

  const visibleToggleMeta = useMemo(
    () =>
      TOGGLE_META_BASE.filter((meta) =>
        visibleStatusFilters.includes(meta.filter),
      ),
    [visibleStatusFilters],
  );

  const filteredElectronics =
    selectedElectronics.filter((electronics) => {
      const watts =
        electronics.watts.match(/\d+/g)?.map(Number) ??
        [];

      const maxWatts = Math.max(...watts, 0);

      const matchesPower =
        powerFilter === "All" ||
        (powerFilter === "Highest" &&
          maxWatts >= 50) ||
        (powerFilter === "Moderate" &&
          maxWatts >= 20 &&
          maxWatts < 50) ||
        (powerFilter === "Low" &&
          maxWatts < 20);

      const matchesArea =
        areaFilter === "All Areas" ||
        electronics.area === areaMap[areaFilter];

      const status =
        getElectronicsStatus(electronics);

      const matchesStatus =
        status ===
        STATUS_FOR_FILTER[
          effectiveStatusFilter
        ];

      return (
        matchesPower &&
        matchesArea &&
        matchesStatus
      );
    });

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
        refreshing={electronicsRefreshing}
        onRefresh={onElectronicsRefresh}
        refreshLabel={t(
          "dashboard.common.pullToRefresh",
        )}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* Header */}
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
      </View>

      <BatteryProtectionPanels
        protection={batteryProtection}
        usableWh={batteryEnergy.usableWh}
        usablePercent={batteryEnergy.usablePercent}
        onCriticalReview={() =>
          setReviewModalVisible(true)
        }
      />

      <PowerHeadroomCard
        metrics={systemFlow}
        detail={`${Math.round(
          systemFlow.safeMaxW,
        )} W cap · ${Math.round(
          combinedRecommendation.selectedAcW,
        )} W selected`}
      />

      <SystemAdvisoryBanner
        advisory={primarySystemAdvisory}
        onAction={() =>
          setElectronicsModalVisible(true)
        }
      />

      <Pressable
        onPress={() =>
          setReviewModalVisible(true)
        }
        style={({ pressed }) => [
          styles.addButton,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={t(
          "batteryProtection.review",
        )}
      >
        <Ionicons
          name="list-outline"
          size={18}
          color={colors.onPrimary}
        />

        <AppText
          variant="caption"
          style={styles.addButtonText}
        >
          {t("batteryProtection.review")}
        </AppText>
      </Pressable>

      {/* Controls */}
        {/* Select Electronics (full spread, above the filters) */}
        <Pressable
          onPress={() =>
            setElectronicsModalVisible(true)
          }
          style={({ pressed }) => [
            styles.addButton,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Select electronics"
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
            Select Electronics
          </AppText>
        </Pressable>

        <View style={styles.controls}>
          {/* Power Filter */}
          <View style={styles.filterWrapper}>
            <Pressable
              onPress={() => {
                setPowerModalVisible(true);
                setAreaModalVisible(false);
              }}
              style={({ pressed }) => [
                styles.filterButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="flash-outline"
                size={18}
                color={colors.accentContent}
              />

              <AppText
                variant="caption"
                style={styles.filterText}
              >
                {powerFilter}
              </AppText>

              <Ionicons
                name="chevron-down-outline"
                size={17}
                color={colors.text}
              />
            </Pressable>
          </View>

          {/* Area Filter */}
          <View style={styles.filterWrapper}>
            <Pressable
              onPress={() => {
                setAreaModalVisible(true);
                setPowerModalVisible(false);
              }}
              style={({ pressed }) => [
                styles.filterButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="location-outline"
                size={18}
                color={colors.accentContent}
              />

              <AppText
                variant="caption"
                style={styles.filterText}
              >
                {areaFilter}
              </AppText>

              <Ionicons
                name="chevron-down-outline"
                size={17}
                color={colors.text}
              />
            </Pressable>
          </View>
        </View>

        {/* Status Filter (only segments with content) */}
        <SlidingToggle
          value={effectiveStatusFilter}
          onChange={setStatusFilter}
          style={styles.statusToggleColors}
          options={visibleToggleMeta.map(
            ({
              filter,
              label,
              tone,
              accessibilityLabel,
            }) => ({
              value: filter,
              label,
              activeColor: getToggleColor(
                colors,
                tone,
              ),
              activeInk:
                filter === "Caution"
                  ? Colors.light.text
                  : undefined,
              accessibilityLabel,
            }),
          )}
        />

        <RecommendationResultPanel
          result={combinedRecommendation}
          style={styles.recommendationPanel}
        />

        <View style={styles.selectedSummaryCard}>
          <View style={styles.selectedSummaryHeader}>
            <Ionicons
              name="list-outline"
              size={Touch.icon}
              color={colors.primary}
            />

            <View style={styles.selectedSummaryText}>
              <AppText
                variant="body"
                style={styles.selectedSummaryTitle}
              >
                {`Selected appliances (${selectedElectronics.length})`}
              </AppText>

              <AppText
                variant="caption"
                style={styles.selectedSummaryDetail}
              >
                {`${Math.round(
                  combinedRecommendation.selectedAcW,
                )} W AC · ${combinedRecommendation.runtimeLabel}`}
              </AppText>
            </View>
          </View>

          <View style={styles.summaryCountRow}>
            <View
              style={[
                styles.countPill,
                { borderColor: colors.primary },
              ]}
            >
              <AppText
                variant="caption"
                style={[
                  styles.countText,
                  { color: colors.primary },
                ]}
              >
                {`${statusCounts.advisable} OK to use`}
              </AppText>
            </View>

            <View
              style={[
                styles.countPill,
                { borderColor: colors.warning },
              ]}
            >
              <AppText
                variant="caption"
                style={[
                  styles.countText,
                  { color: colors.warning },
                ]}
              >
                {`${statusCounts.care} Use with care`}
              </AppText>
            </View>

            <View
              style={[
                styles.countPill,
                { borderColor: colors.error },
              ]}
            >
              <AppText
                variant="caption"
                style={[
                  styles.countText,
                  { color: colors.error },
                ]}
              >
                {`${statusCounts.notAdvisable} Not advisable`}
              </AppText>
            </View>
          </View>
        </View>

        {/* Electronics */}
        <View style={[electronicsCardGrid, { marginTop: 20 }]}>
          {filteredElectronics.length === 0 ? (
            <EmptyState
              title={
                selectedElectronics.length === 0
                  ? "No Electronics"
                  : effectiveStatusFilter ===
                      "Advisable"
                    ? "No Advisable Electronics"
                    : effectiveStatusFilter ===
                        "Caution"
                      ? "No Electronics to Use With Care"
                      : "No Not Advisable Electronics"
              }
              description={
                selectedElectronics.length === 0
                  ? "No electronics have been selected yet."
                  : "No electronics match the selected filters."
              }
              icon={
                selectedElectronics.length === 0
                  ? "cube-outline"
                  : effectiveStatusFilter ===
                      "Advisable"
                    ? "checkmark-circle-outline"
                    : effectiveStatusFilter ===
                        "Caution"
                      ? "warning-outline"
                      : "alert-circle-outline"
              }
            />
          ) : (
            filteredElectronics.map((electronics) => {
              const status =
                getElectronicsStatus(electronics);

              const statusMapped =
                statusMeta(status);

              return (
                <ElectronicsStatusBox
                  key={electronics.id}
                  name={electronics.name}
                  wattage={electronics.watts}
                  status={
                    statusMapped.label
                  }
                  statusTone={
                    statusMapped.tone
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
            })
          )}
        </View>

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
        onSave={handleElectronicsSave}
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
        reserveBlocked={systemFlow.cutoff}
      />

      <ElectronicsReviewModal
        visible={reviewModalVisible}
        onClose={() =>
          setReviewModalVisible(false)
        }
        items={reviewItems}
        blocked={selectionBlocked}
        blockedReason={selectionBlockedReason}
      />

      {/* ========================================================
          POWER LEVEL MODAL
      ======================================================== */}
      <DropdownModal
        visible={powerModalVisible}
        title="Power Level"
        onClose={() =>
          setPowerModalVisible(false)
        }
      >
        {(
          [
            "All",
            "Highest",
            "Moderate",
            "Low",
          ] as PowerLevel[]
        ).map((option) => (
          <RadioOptionRow
            key={option}
            label={option}
            selected={
              powerFilter === option
            }
            onPress={() =>
              handlePowerFilter(option)
            }
          />
        ))}
      </DropdownModal>

      {/* ========================================================
          AREA MODAL
      ======================================================== */}
      <DropdownModal
        visible={areaModalVisible}
        title="Area"
        onClose={() =>
          setAreaModalVisible(false)
        }
      >
        {(
          [
            "All Areas",
            "General",
            "Living Area",
            "Bedroom",
            "Kitchen Area",
            "Work/Study Area",
            "Bathroom Area",
            "Custom",
          ] as Area[]
        ).map((option) => (
          <RadioOptionRow
            key={option}
            label={option}
            selected={areaFilter === option}
            onPress={() =>
              handleAreaFilter(option)
            }
          />
        ))}
      </DropdownModal>
    </ScreenContainer2>
  );
}

const dimensions = {
  padding: 16,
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
    padding: dimensions.padding,
    paddingBottom: 24,
  },

  sectionHeader: {
    marginBottom: 12,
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

  controls: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: dimensions.gap,
    marginBottom: 18,
    zIndex: 20,
  },

  addButton: {
    width: "100%",
    minHeight: Control.button,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: dimensions.gap,
  },

  addButtonText: {
    color: colors.onPrimary,
    fontWeight: "700",
  },

  filterWrapper: {
    flex: 1,
    position: "relative",
  },

  filterButton: {
    minHeight: Control.button,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.glass.white,
    borderWidth: dimensions.borderWidth,
    borderColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 11,
    gap: 6,
  },

  filterText: {
    flex: 1,
    color: colors.text,
    fontWeight: "600",
  },

  pressed: {
    opacity: 0.7,
  },

  electronicsSection: {
    width: "100%",
    marginBottom: 18,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "700",
    marginBottom: 10,
  },

  statusToggleColors: {
    width: "100%",
    maxWidth: 360,
    alignSelf: "center",
    backgroundColor: colors.glass.white,
    borderColor: colors.border,
    borderRadius: Radius.md,
    marginTop: 10,
  },

  recommendationPanel: {
    marginTop: 20,
    width: "100%",
  },

  selectedSummaryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginTop: 12,
    padding: 12,
    width: "100%",
  },

  selectedSummaryHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    minHeight: Touch.target,
  },

  selectedSummaryText: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },

  selectedSummaryTitle: {
    color: colors.text,
    fontWeight: "700",
  },

  selectedSummaryDetail: {
    color: colors.textSecondary,
    fontSize: 12,
  },

  summaryCountRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },

  countPill: {
    borderWidth: 1,
    borderRadius: 999,
    minHeight: Touch.target - 12,
    justifyContent: "center",
    paddingHorizontal: 10,
  },

  countText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
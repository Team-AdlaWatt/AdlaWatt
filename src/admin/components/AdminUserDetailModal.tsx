import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import BatteryLevelChart from "@/components/charts/BatteryLevelChart";
import ScaledAreaChart from "@/components/charts/ScaledAreaChart";
import SegmentedRange from "@/components/charts/SegmentedRange";
import AppText from "@/components/ui/AppText";
import EmptyState from "@/components/ui/EmptyState";
import UserAvatar from "@/components/ui/UserAvatar";
import { Radius, Spacing } from "@/constants/theme";
import { Touch } from "@/constants/sizing";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

import AdminMetricTile from "@/admin/components/AdminMetricTile";
import {
  AdminTabError,
  AdminTabLoading,
} from "@/admin/components/AdminTabShared";
import type { AdminHistoryRange } from "@/admin/constants";
import {
  ADMIN_ANALYTICS_FREQUENCIES,
  ADMIN_LOAD,
  ADMIN_LOAD_FILL,
  ADMIN_SOLAR,
  ADMIN_SOLAR_FILL,
  frequencyToRange,
  rangeToFrequency,
  summarizeLoad,
  summarizeSolar,
} from "@/admin/analyticsData";
import {
  batterySeriesPoints,
  detailRangeLabel,
  userDisplayName,
  userHasHistory,
  userLiveTiles,
  userSeriesToFleetPoints,
  userSummaryTiles,
} from "@/admin/userData";
import {
  ADMIN_HISTORY_MAX_ROWS,
  getAdminUserBaseDetail,
  getAdminUserHistoryDetail,
  type AdminUser,
  type AdminUserDetail,
} from "@/services/adminService";
import type { ChartFrequency } from "@/services/analyticsService";

// ============================================================
// ADMIN USER DETAIL MODAL
//
// Bottom sheet opened from a Users row. Shows:
//   1. Account   — username / email / role / joined / onboarding
//   2. Live      — current monitoring snapshot (public.monitoring)
//   3. History   — range selector + windowed summary tiles
//   4. SoC / Solar / Load charts for the selected range
//
// Read-only. Data comes from ordinary SELECTs that the admin
// RLS policies allow across all accounts; the modal never
// mutates. Range switching caches per range and ignores stale
// responses.
// ============================================================

interface AdminUserDetailModalProps {
  visible: boolean;
  user: AdminUser | null;
  onClose: () => void;
}

function formatJoined(iso: string | null): string {
  if (!iso) {
    return "—";
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const colors = useAppColors();

  return (
    <View style={layoutStyles.detailRow}>
      <AppText
        variant="caption"
        style={[
          layoutStyles.detailLabel,
          { color: colors.textSecondary },
        ]}
      >
        {label}
      </AppText>

      <AppText
        variant="caption"
        style={[
          layoutStyles.detailValue,
          { color: colors.text },
        ]}
        numberOfLines={2}
      >
        {value}
      </AppText>
    </View>
  );
}

const layoutStyles = StyleSheet.create({
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 2,
  },

  detailLabel: { fontSize: 12, flexShrink: 0 },

  detailValue: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
});

export default function AdminUserDetailModal({
  visible,
  user,
  onClose,
}: AdminUserDetailModalProps) {
  const colors = useAppColors();
  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  const [range, setRange] =
    useState<AdminHistoryRange>(24);
  const [baseState, setBaseState] = useState<{
    key: string;
    data: Pick<AdminUserDetail, "profile" | "live"> | null;
    error: string | null;
  }>({ key: "", data: null, error: null });
  const [histories, setHistories] = useState<
    Partial<
      Record<
        string,
        Pick<
          AdminUserDetail,
          | "hours"
          | "bucket_hours"
          | "summary"
          | "series"
          | "truncated"
          | "historyError"
        >
      >
    >
  >({});
  const [baseReloadKey, setBaseReloadKey] = useState(0);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);

  const userId = user?.id ?? null;
  const baseRequestKey = `${visible ? "1" : "0"}:${userId ?? ""}:${baseReloadKey}`;
  const activeBaseState =
    baseState.key === baseRequestKey ? baseState : null;
  const base = activeBaseState?.data ?? null;
  const baseError = activeBaseState?.error ?? null;
  const historyKey = `${userId ?? ""}:${range}:${historyReloadKey}`;
  const history = histories[historyKey] ?? null;
  const historyLoading =
    visible && userId !== null && base !== null && !history;
  const detail = base
    ? ({
        ...base,
        hours: range,
        bucket_hours:
          history?.bucket_hours ?? (range === 24 ? 1 : range === 168 ? 6 : 24),
        summary:
          history?.summary ?? {
            avg_battery: null,
            min_battery: null,
            max_battery: null,
            solar_wh: 0,
            avg_load_w: null,
            load_wh: 0,
            sample_count: 0,
          },
        series: history?.series ?? [],
        truncated: history?.truncated ?? false,
        historyError: history?.historyError ?? null,
      } as AdminUserDetail)
    : null;
  const frequency = rangeToFrequency(range);
  const loading =
    visible &&
    userId !== null &&
    activeBaseState === null;

  useEffect(() => {
    if (!visible || !userId) return;
    let cancelled = false;

    void getAdminUserBaseDetail(userId).then((result) => {
      if (cancelled) return;
      setBaseState({
        key: baseRequestKey,
        data: result.data,
        error: result.data
          ? null
          : result.error || "Failed to load user details",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [visible, userId, baseReloadKey, baseRequestKey]);

  useEffect(() => {
    if (!visible || !userId || !base) return;
    if (histories[historyKey]) return;
    let cancelled = false;

    void getAdminUserHistoryDetail(userId, range).then((result) => {
      if (cancelled) return;
      setHistories((previous) => ({
        ...previous,
        [historyKey]: result.data,
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [visible, userId, base, range, historyKey, histories]);

  const summaryTiles = useMemo(
    () => userSummaryTiles(detail?.summary ?? null),
    [detail],
  );

  const liveTiles = useMemo(
    () => userLiveTiles(detail?.live ?? null),
    [detail],
  );

  const solar = useMemo(
    () =>
      summarizeSolar(
        userSeriesToFleetPoints(detail?.series ?? null),
        range,
      ),
    [detail, range],
  );

  const load = useMemo(
    () =>
      summarizeLoad(
        userSeriesToFleetPoints(detail?.series ?? null),
        range,
      ),
    [detail, range],
  );

  const batteryPoints = useMemo(
    () => batterySeriesPoints(detail, range),
    [detail, range],
  );

  const socTiles = useMemo(() => {
    const values = batteryPoints.map((point) => point.value);
    const latest = values.length
      ? values[values.length - 1]
      : null;
    const average = values.length
      ? values.reduce((sum, value) => sum + value, 0) /
        values.length
      : null;
    const lowest = values.length
      ? Math.min(...values)
      : null;

    const formatSoc = (value: number | null) =>
      value == null || !Number.isFinite(value)
        ? "—"
        : `${Math.round(value)}%`;

    return [
      { label: "Latest", value: formatSoc(latest) },
      { label: "Average", value: formatSoc(average) },
      { label: "Lowest", value: formatSoc(lowest) },
    ];
  }, [batteryPoints]);

  const displayName = user
    ? userDisplayName(user)
    : "User";

  const headerSubtitle = user
    ? [user.role, user.email].filter(Boolean).join(" · ")
    : "";

  const profileRows = useMemo(() => {
    if (!detail) {
      return [];
    }

    return [
      {
        label: "Username",
        value: detail.profile.username || "—",
      },
      {
        label: "Email",
        value: detail.profile.email || "—",
      },
      { label: "Role", value: detail.profile.role },
      {
        label: "Joined",
        value: formatJoined(detail.profile.created_at),
      },
      {
        label: "Onboarding",
        value: detail.profile.onboarding_completed
          ? "Completed"
          : "Pending",
      },
      {
        label: "Monitor ID",
        value:
          detail.live.monitor_id == null
            ? "—"
            : String(detail.live.monitor_id),
      },
    ];
  }, [detail]);

  const onSegmentedChange = (value: ChartFrequency) => {
    setRange(frequencyToRange(value));
  };

  const retry = () => {
    if (!base) {
      setBaseReloadKey((key) => key + 1);
      return;
    }
    setHistoryReloadKey((key) => key + 1);
  };

  const hasHistory = history ? userHasHistory(detail) : false;
  const historyPending = !!base && !history && historyLoading;
  const hasSocSeries = batteryPoints.length > 0;
  const hasSolarSeries = solar.labels.length > 0;
  const hasLoadSeries = load.labels.length > 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <UserAvatar
                username={displayName}
                photoUrl={null}
                size={40}
              />

              <View style={styles.headerText}>
                <AppText
                  variant="heading"
                  style={styles.headerTitle}
                  numberOfLines={1}
                >
                  {displayName}
                </AppText>

                {headerSubtitle ? (
                  <AppText
                    variant="caption"
                    style={styles.headerSubtitle}
                    numberOfLines={1}
                  >
                    {headerSubtitle}
                  </AppText>
                ) : null}
              </View>
            </View>

            <Pressable
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close user details"
            >
              <Ionicons
                name="close"
                size={24}
                color={colors.headerContent}
              />
            </Pressable>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentContainer}
            showsVerticalScrollIndicator
          >
            {!detail ? (
              loading ? (
                <AdminTabLoading />
              ) : (
                <AdminTabError
                  message={
                    baseError || "User details are unavailable"
                  }
                  onRetry={retry}
                />
              )
            ) : (
              <>
                {/* 1. ACCOUNT */}
                <AnalyticsPrototypeCard
                  icon="person-circle-outline"
                  title="Account"
                >
                  {profileRows.map((row) => (
                    <DetailRow
                      key={row.label}
                      label={row.label}
                      value={row.value}
                    />
                  ))}
                </AnalyticsPrototypeCard>

                {/* 2. LIVE SYSTEM */}
                <AnalyticsPrototypeCard
                  icon="hardware-chip-outline"
                  title="Live System"
                >
                  <View style={styles.metricGrid4}>
                    {liveTiles.row1.map((tile) => (
                      <AdminMetricTile
                        key={tile.label}
                        label={tile.label}
                        value={tile.value}
                      />
                    ))}
                  </View>

                  <View style={styles.metricGrid4}>
                    {liveTiles.row2.map((tile) => (
                      <AdminMetricTile
                        key={tile.label}
                        label={tile.label}
                        value={tile.value}
                      />
                    ))}
                  </View>
                </AnalyticsPrototypeCard>

                {/* 3. HISTORY SUMMARY */}
                <AnalyticsPrototypeCard
                  icon="stats-chart-outline"
                  title="History Summary"
                >
                  <SegmentedRange
                    cardKey="admin-user-history"
                    value={frequency}
                    onChange={onSegmentedChange}
                    options={ADMIN_ANALYTICS_FREQUENCIES}
                  />

                  <View style={styles.rangeCaptionRow}>
                    <AppText
                      variant="caption"
                      style={[
                        styles.rangeCaption,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {detailRangeLabel(range)}
                    </AppText>

                    <AppText
                      variant="caption"
                      style={[
                        styles.rangeCaption,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {detail.summary.sample_count} samples
                    </AppText>
                  </View>

                  <View style={styles.metricGrid4}>
                    {summaryTiles.row1.map((tile) => (
                      <AdminMetricTile
                        key={tile.label}
                        label={tile.label}
                        value={tile.value}
                      />
                    ))}
                  </View>

                  <View style={styles.metricGrid4}>
                    {summaryTiles.row2.map((tile) => (
                      <AdminMetricTile
                        key={tile.label}
                        label={tile.label}
                        value={tile.value}
                      />
                    ))}
                  </View>

                  {detail.truncated ? (
                    <AppText
                      variant="caption"
                      style={[
                        styles.rangeCaption,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Dense range - totals and charts use the most recent{" "}
                      {ADMIN_HISTORY_MAX_ROWS.toLocaleString()}{" "}samples.
                    </AppText>
                  ) : null}

                  {detail.historyError ? (
                    <AppText
                      variant="caption"
                      style={[
                        styles.rangeCaption,
                        { color: colors.error },
                      ]}
                    >
                      History unavailable: {detail.historyError}
                    </AppText>
                  ) : null}
                </AnalyticsPrototypeCard>

                {!hasHistory ? (
                  <EmptyState
                    icon="time-outline"
                    title="No history in this range"
                    description="Battery, solar, and load trends will appear here once this device reports data."
                  />
                ) : (
                  <>
                    {/* 4. BATTERY SoC */}
                    <AnalyticsPrototypeCard
                      icon="battery-half-outline"
                      title="Battery Level (SoC)"
                    >
                      <View style={styles.metricGrid3}>
                        {socTiles.map((tile) => (
                          <AdminMetricTile
                            key={tile.label}
                            label={tile.label}
                            value={tile.value}
                          />
                        ))}
                      </View>

                      {hasSocSeries ? (
                        <BatteryLevelChart
                          points={batteryPoints}
                          showStats={false}
                        />
                      ) : (
                        <AppText
                          variant="caption"
                          style={[
                            styles.emptyCardText,
                            { color: colors.textSecondary },
                          ]}
                        >
                          No battery samples in this range.
                        </AppText>
                      )}
                    </AnalyticsPrototypeCard>

                    {/* 5. SOLAR YIELD */}
                    <AnalyticsPrototypeCard
                      icon="sunny-outline"
                      title="Solar Yield"
                    >
                      <View style={styles.metricGrid3}>
                        <AdminMetricTile
                          label="Collected"
                          value={`${solar.collectedWh.toFixed(
                            1,
                          )} Wh`}
                        />
                        <AdminMetricTile
                          label="Peak PV"
                          value={`${solar.peakW.toFixed(
                            1,
                          )} W`}
                        />
                        <AdminMetricTile
                          label="Avg PV"
                          value={`${solar.avgW.toFixed(
                            1,
                          )} W`}
                        />
                      </View>

                      {hasSolarSeries ? (
                        <ScaledAreaChart
                          values={solar.seriesW}
                          labels={solar.labels}
                          strokeColor={ADMIN_SOLAR}
                          fillColor={ADMIN_SOLAR_FILL}
                          legendLabel={`Solar PV (${frequency} • W)`}
                        />
                      ) : (
                        <AppText
                          variant="caption"
                          style={[
                            styles.emptyCardText,
                            { color: colors.textSecondary },
                          ]}
                        >
                          No solar samples in this range.
                        </AppText>
                      )}
                    </AnalyticsPrototypeCard>

                    {/* 6. LOAD CONSUMPTION */}
                    <AnalyticsPrototypeCard
                      icon="bulb-outline"
                      title="Load Consumption"
                    >
                      <View style={styles.metricGrid3}>
                        <AdminMetricTile
                          label="Consumed"
                          value={`${load.collectedWh.toFixed(
                            1,
                          )} Wh`}
                        />
                        <AdminMetricTile
                          label="Average"
                          value={`${load.avgW.toFixed(
                            1,
                          )} W`}
                        />
                        <AdminMetricTile
                          label="Peak Load"
                          value={`${load.peakW.toFixed(
                            1,
                          )} W`}
                        />
                      </View>

                      {hasLoadSeries ? (
                        <ScaledAreaChart
                          values={load.seriesW}
                          labels={load.labels}
                          strokeColor={ADMIN_LOAD}
                          fillColor={ADMIN_LOAD_FILL}
                          legendLabel={`Load Demand (${frequency} • W)`}
                        />
                      ) : (
                        <AppText
                          variant="caption"
                          style={[
                            styles.emptyCardText,
                            { color: colors.textSecondary },
                          ]}
                        >
                          No load samples in this range.
                        </AppText>
                      )}
                    </AnalyticsPrototypeCard>
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "flex-end",
    },

    sheet: {
      height: "92%",
      backgroundColor: colors.background,
      borderTopLeftRadius: Radius.lg,
      borderTopRightRadius: Radius.lg,
      overflow: "hidden",
    },

    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: Spacing.lg,
      paddingVertical: Spacing.md,
      backgroundColor: colors.headerBackground,
    },

    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
      minWidth: 0,
    },

    headerText: { flex: 1, minWidth: 0 },

    headerTitle: {
      color: colors.headerContent,
      fontSize: 16,
      fontWeight: "800",
    },

    headerSubtitle: {
      color: colors.onPrimaryMuted,
      fontSize: 12,
      marginTop: 1,
    },

    closeButton: {
      width: Touch.target,
      height: Touch.target,
      alignItems: "center",
      justifyContent: "center",
    },

    content: {
      flex: 1,
      backgroundColor: colors.background,
    },

    contentContainer: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 32,
    },

    metricGrid3: {
      flexDirection: "row",
      gap: 8,
    },

    metricGrid4: {
      flexDirection: "row",
      gap: 4,
    },

    rangeCaptionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },

    rangeCaption: { fontSize: 12 },

    emptyCardText: {
      fontSize: 12,
      fontWeight: "600",
      textAlign: "center",
      paddingVertical: 16,
    },
  });

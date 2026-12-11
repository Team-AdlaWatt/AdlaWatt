import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import BatteryActivityDonut from "@/components/charts/BatteryActivityDonut";
import ScaledAreaChart from "@/components/charts/ScaledAreaChart";
import SegmentedRange from "@/components/charts/SegmentedRange";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import AppText from "@/components/ui/AppText";
import EmptyState from "@/components/ui/EmptyState";
import { useAppColors } from "@/hooks/useAppColors";

import type { AdminHistoryRange } from "@/admin/constants";
import { formatEnergyWh, formatPowerW } from "@/admin/format";
import AdminMetricTile from "@/admin/components/AdminMetricTile";
import {
  AdminFreshness,
  AdminTabError,
  AdminTabLoading,
} from "@/admin/components/AdminTabShared";
import {
  ADMIN_ANALYTICS_FREQUENCIES,
  ADMIN_LOAD,
  ADMIN_LOAD_FILL,
  ADMIN_SOLAR,
  ADMIN_SOLAR_FILL,
  fleetBatteryActivity,
  fleetSnapshotTiles,
  frequencyToRange,
  historyHasSamples,
  rangeToFrequency,
  summarizeLoad,
  summarizeSolar,
} from "@/admin/analyticsData";
import type {
  AdminFleetHistoryPoint,
  AdminFleetOverview,
} from "@/services/adminService";
import type { ChartFrequency } from "@/services/analyticsService";

// ============================================================
// ADMIN ANALYTICS TAB
//
// Visually identical to the household analytics screen
// (src/app/dashboard/analytics.tsx): ScreenHeaderCard +
// AnalyticsPrototypeCard + SegmentedRange + metricGrid tiles +
// ScaledAreaChart + BatteryActivityDonut. Fleet-wide read-only
// data from the admin RPCs. No user screen is modified.
// ============================================================

interface AdminAnalyticsTabProps {
  overview: AdminFleetOverview | null;
  history: AdminFleetHistoryPoint[] | null;
  range: AdminHistoryRange;
  onRangeChange: (range: AdminHistoryRange) => void;
  loading: boolean;
  historyLoading: boolean;
  error: string | null;
  stale: boolean;
  lastUpdated: string | null;
  onRetry: () => void;
}

export default function AdminAnalyticsTab({
  overview,
  history,
  range,
  onRangeChange,
  loading,
  historyLoading,
  error,
  stale,
  lastUpdated,
  onRetry,
}: AdminAnalyticsTabProps) {
  const colors = useAppColors();
  const frequency = rangeToFrequency(range);

  const snapshot = useMemo(
    () => fleetSnapshotTiles(overview),
    [overview],
  );

  const solar = useMemo(
    () => summarizeSolar(history, range),
    [history, range],
  );

  const load = useMemo(
    () => summarizeLoad(history, range),
    [history, range],
  );

  const activity = useMemo(
    () => fleetBatteryActivity(history),
    [history],
  );

  const hasChartData = historyHasSamples(history);

  const onSegmentedChange = (
    value: ChartFrequency,
  ) => {
    onRangeChange(frequencyToRange(value));
  };

  if (loading && overview === null) {
    return <AdminTabLoading />;
  }

  if (overview === null) {
    return (
      <AdminTabError
        message={error || "No fleet data available"}
        onRetry={onRetry}
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeaderCard
        title="Analytics"
        subtitle="Fleet-wide battery, solar, and load status."
      />

      {/* FLEET SNAPSHOT */}
      <AnalyticsPrototypeCard
        icon="pulse-outline"
        title="Fleet Snapshot"
      >
        <View style={styles.metricGrid4}>
          {snapshot.row1.map((tile) => (
            <AdminMetricTile
              key={tile.label}
              label={tile.label}
              value={tile.value}
            />
          ))}
        </View>

        <View style={styles.metricGrid4}>
          {snapshot.row2.map((tile) => (
            <AdminMetricTile
              key={tile.label}
              label={tile.label}
              value={tile.value}
            />
          ))}
        </View>
      </AnalyticsPrototypeCard>

      {historyLoading && history === null ? (
        <View style={styles.inlineLoading}>
          <AdminTabLoading />
        </View>
      ) : !hasChartData ? (
        <EmptyState
          icon="time-outline"
          title="No history in this range"
          description="Fleet battery, solar, and load trends will appear here once devices report data."
        />
      ) : (
        <>
          {/* 1. SOLAR YIELD (PV ENERGY) */}
          <AnalyticsPrototypeCard
            icon="sunny-outline"
            title="Solar Yield (PV Energy)"
          >
            <SegmentedRange
              cardKey="admin-solar"
              value={frequency}
              onChange={onSegmentedChange}
              options={ADMIN_ANALYTICS_FREQUENCIES}
            />

            <View style={styles.metricGrid3}>
              <AdminMetricTile
                label="Collected"
                value={formatEnergyWh(solar.collectedWh)}
              />
              <AdminMetricTile
                label="Peak PV"
                value={formatPowerW(solar.peakW)}
              />
              <AdminMetricTile
                label="Avg PV"
                value={formatPowerW(solar.avgW)}
              />
            </View>

            <ScaledAreaChart
              values={solar.seriesW}
              labels={solar.labels}
              strokeColor={ADMIN_SOLAR}
              fillColor={ADMIN_SOLAR_FILL}
              legendLabel={`Fleet Solar PV (${frequency} • W)`}
            />
          </AnalyticsPrototypeCard>

          {/* 2. LOAD CONSUMPTION */}
          <AnalyticsPrototypeCard
            icon="bulb-outline"
            title="Load Consumption"
          >
            <SegmentedRange
              cardKey="admin-load"
              value={frequency}
              onChange={onSegmentedChange}
              options={ADMIN_ANALYTICS_FREQUENCIES}
            />

            <View style={styles.metricGrid3}>
              <AdminMetricTile
                label="Consumed"
                value={formatEnergyWh(load.collectedWh)}
              />
              <AdminMetricTile
                label="Average"
                value={formatPowerW(load.avgW)}
              />
              <AdminMetricTile
                label="Peak Load"
                value={formatPowerW(load.peakW)}
              />
            </View>

            <ScaledAreaChart
              values={load.seriesW}
              labels={load.labels}
              strokeColor={ADMIN_LOAD}
              fillColor={ADMIN_LOAD_FILL}
              legendLabel={`Fleet Load Demand (${frequency} • W)`}
            />
          </AnalyticsPrototypeCard>

          {/* 3. BATTERY ACTIVITY (SOC STATES) */}
          <AnalyticsPrototypeCard
            icon="battery-half-outline"
            title="Battery Activity (SoC States)"
          >
            <SegmentedRange
              cardKey="admin-battery"
              value={frequency}
              onChange={onSegmentedChange}
              options={ADMIN_ANALYTICS_FREQUENCIES}
            />

            <View style={styles.metricGrid4}>
              <AdminMetricTile
                label="Charging"
                value={`${activity[0].percent}%`}
              />
              <AdminMetricTile
                label="Discharging"
                value={`${activity[1].percent}%`}
              />
              <AdminMetricTile
                label="Pass-Through"
                value={`${activity[2].percent}%`}
              />
              <AdminMetricTile
                label="Idle"
                value={`${activity[3].percent}%`}
              />
            </View>

            <BatteryActivityDonut slices={activity} />

            <AppText
              variant="caption"
              style={[
                styles.donutNote,
                { color: colors.textSecondary },
              ]}
            >
              Estimated from fleet battery trend across the
              selected range.
            </AppText>
          </AnalyticsPrototypeCard>
        </>
      )}

      <AdminFreshness
        lastUpdated={lastUpdated}
        stale={stale}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%" },
  metricGrid3: { flexDirection: "row", gap: 8 },
  metricGrid4: { flexDirection: "row", gap: 4 },
  inlineLoading: { width: "100%" },
  donutNote: { fontSize: 12, marginTop: 4 },
});

import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import AppText from "@/components/ui/AppText";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import type { ForecastResult } from "@/services/forecast";
import {
  formatBestSunSummary,
  formatClockTime,
  formatDataAge,
  formatForecastDay,
  formatForecastSummary,
  isStaleReading,
  outsideScopeNotice,
  resolveCondition,
  type WeatherSeverity,
} from "@/services/weatherConfig";
import type { WeatherData } from "@/services/weatherForecast";

export type WeatherCardData = Omit<
  WeatherData,
  "outsideScope" | "conditionId" | "iconCode" | "rainMm"
> &
  Partial<
    Pick<
      WeatherData,
      "outsideScope" | "conditionId" | "iconCode" | "rainMm"
    >
  >;

export type WeatherCardProps = {
  weather?: WeatherCardData | null;
  loading: boolean;
  forecast?: ForecastResult | null;
  forecastLoading?: boolean;
  forecastError?: string;
  onRefreshToday?: () => void;
  todayRefreshing?: boolean;
  weatherError?: { code: string; message: string } | null;
  style?: StyleProp<ViewStyle>;
};

type BadgePalette = {
  bg: string;
  border: string;
  text: string;
};

function getWeatherBadgePalette(
  severity: WeatherSeverity,
  description: string,
  colors: AppColors,
): BadgePalette {
  switch (severity) {
    case "clear":
      return colors.weather.clear;
    case "cloudy":
      if (/partly|few|scattered|broken/i.test(description)) {
        return colors.weather.partlyCloudy;
      }
      return colors.weather.overcast;
    case "fog":
      return colors.weather.fog;
    case "light":
      return colors.weather.yellow;
    case "moderate":
      return colors.weather.orange;
    case "severe":
      return colors.weather.red;
    default:
      return colors.weather.clear;
  }
}

export default function WeatherCard({
  weather = null,
  loading,
  forecast = null,
  forecastLoading = false,
  forecastError = "",
  onRefreshToday,
  todayRefreshing = false,
  weatherError = null,
  style,
}: WeatherCardProps) {
  const colors = useAppColors();
  const d = colors.dashboard;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();

  const isNarrow = width < 360;
  const isTablet = width >= 600;

  const hasTemp =
    weather != null &&
    typeof weather.temperature === "number" &&
    Number.isFinite(weather.temperature);
  const hasFeels =
    !loading &&
    typeof weather?.feelsLike === "number" &&
    Number.isFinite(weather.feelsLike);
  const hasHumidity =
    !loading &&
    typeof weather?.humidity === "number" &&
    Number.isFinite(weather.humidity);

  const tempValue = loading
    ? "—"
    : hasTemp
      ? `${Math.round(Number(weather.temperature))}°C`
      : "—";

  const feelsLikeText =
    !loading && hasFeels && hasTemp
      ? `Feels like ${Math.round(Number(weather.feelsLike))}°C${
          hasHumidity
            ? ` · Humidity ${Math.round(Number(weather.humidity))}%`
            : ""
        }`
      : undefined;

  const todayLocationLabel = weather?.city ?? "—";
  const description = weather?.description ?? "Clear sky";
  const mainGroup = weather?.mainGroup;

  const condition = resolveCondition(description, mainGroup);
  const weatherBadge = getWeatherBadgePalette(
    condition.severity,
    description,
    colors,
  );

  const todayLabel = formatForecastDay(new Date());
  const isPeakDay = (solarOutlook: string): boolean =>
    solarOutlook === "High";

  const summaryDays = forecast
    ? forecast.upcoming.slice(0, 4).map((day) => ({
        weekday: day.weekday,
        isRainy:
          day.peakSeverity === "severe" ||
          day.peakSeverity === "light" ||
          day.peakSeverity === "moderate",
        isHighSun: isPeakDay(day.solarOutlook),
        isCold: day.tempFlag === "cold" || day.tempFlag === "both",
        isHot: day.tempFlag === "hot" || day.tempFlag === "both",
      }))
    : [];

  const peakSummary =
    summaryDays.length === 0
      ? formatBestSunSummary(null)
      : formatForecastSummary(summaryDays);

  const todayObservedAt = weather?.observedAt;
  const todayStale = !!weather && isStaleReading(todayObservedAt);
  const todayAgeLabel =
    typeof todayObservedAt === "number"
      ? formatDataAge(todayObservedAt)
      : null;

  const outsideScope = weather?.outsideScope === true;
  const canTapRefresh = typeof onRefreshToday === "function";
  const todayBusy = loading || todayRefreshing;

  const hasWeatherError = !loading && !weather && !!weatherError;
  const isLocationError =
    !!weatherError &&
    (weatherError.code === "permission_denied" ||
      weatherError.code === "services_disabled" ||
      weatherError.code === "location_unavailable");
  const weatherErrorTitle = isLocationError
    ? "Location needed"
    : "Weather unavailable";

  const headerIconName: keyof typeof Ionicons.glyphMap = hasWeatherError
    ? isLocationError
      ? "location-outline"
      : "cloud-offline-outline"
    : condition.icon;

  const headerIconBg = hasWeatherError
    ? d.batPillBgOffline
    : weatherBadge.bg;
  const headerIconColor = hasWeatherError
    ? d.batPillTextOffline
    : weatherBadge.text;

  const headerPillBg = hasWeatherError
    ? d.batPillBgOffline
    : weatherBadge.bg;
  const headerPillBorder = hasWeatherError
    ? d.gridBorder
    : weatherBadge.border;
  const headerPillText = hasWeatherError
    ? d.batPillTextOffline
    : weatherBadge.text;
  const headerPillLabel = hasWeatherError
    ? isLocationError
      ? "Location Needed"
      : "Unavailable"
    : description;

  return (
    <View
      style={[
        styles.card,
        { borderColor: d.cardBorder },
        style,
      ]}
      accessibilityLabel={`Weather Monitoring. ${hasWeatherError ? weatherErrorTitle : `${tempValue}, ${description}`}`}
    >
      {/* HEADER — Matches PvCard / BatteryStatusCard */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.iconChip,
              { backgroundColor: headerIconBg },
            ]}
          >
            <Ionicons
              name={headerIconName}
              size={22}
              color={headerIconColor}
            />
          </View>

          <View style={styles.headerText}>
            <View style={styles.titleRow}>
              <AppText
                variant="caption"
                style={[styles.title, { color: d.cardBorder }]}
              >
                Weather Monitoring
              </AppText>
            </View>

            <View style={styles.valueRow}>
              <AppText style={styles.value}>
                {hasWeatherError
                  ? weatherErrorTitle
                  : todayBusy
                    ? "…"
                    : tempValue}
              </AppText>
              {!hasWeatherError ? (
                <AppText
                  style={[styles.subValue, { color: d.metricLabel }]}
                >
                  {` • ${todayLabel.weekday}, ${todayLabel.date}`}
                </AppText>
              ) : null}
            </View>
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: headerPillBg,
              borderColor: headerPillBorder,
            },
          ]}
        >
          <AppText
            numberOfLines={1}
            style={[
              styles.statusText,
              { color: headerPillText },
            ]}
          >
            {headerPillLabel}
          </AppText>
        </View>
      </View>

      {/* TODAY SECTION */}
      <View style={[styles.sectionBlock, { borderTopColor: d.gridBorder }]}>
        <AppText style={[styles.sectionTag, { color: d.metricLabel }]}>
          Today
        </AppText>

        {hasWeatherError ? (
          <View
            style={[
              styles.errorState,
              {
                borderColor: d.cardBorder,
                backgroundColor: d.loadFooterBg,
              },
            ]}
          >
            <View
              style={[
                styles.iconChip,
                { backgroundColor: d.batPillBgOffline },
              ]}
            >
              <Ionicons
                name={
                  isLocationError
                    ? "location-outline"
                    : "cloud-offline-outline"
                }
                size={22}
                color={colors.primary}
              />
            </View>

            <AppText style={styles.errorTitle}>
              {weatherErrorTitle}
            </AppText>

            <AppText
              style={[styles.errorMessage, { color: d.metricLabel }]}
            >
              {weatherError?.message}
            </AppText>

            <View style={styles.errorActions}>
              {isLocationError ? (
                <Pressable
                  style={styles.errorPrimaryBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Open Settings"
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                >
                  <AppText style={styles.errorPrimaryText}>
                    Open Settings
                  </AppText>
                </Pressable>
              ) : null}

              {canTapRefresh ? (
                <Pressable
                  style={[
                    isLocationError
                      ? styles.errorSecondaryBtn
                      : styles.errorPrimaryBtn,
                    todayBusy ? styles.errorDisabled : null,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Try again"
                  accessibilityState={{
                    busy: todayBusy,
                    disabled: todayBusy,
                  }}
                  disabled={todayBusy}
                  onPress={onRefreshToday}
                >
                  <AppText
                    style={
                      isLocationError
                        ? styles.errorSecondaryText
                        : styles.errorPrimaryText
                    }
                  >
                    {todayBusy ? "Trying…" : "Try again"}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : (
          <Pressable
            style={({ pressed }) => [
              styles.todayCard,
              {
                borderColor: d.cardBorder,
                backgroundColor: colors.surface,
                paddingHorizontal: isNarrow ? 10 : 12,
                gap: isNarrow ? 8 : 10,
              },
              todayStale ? styles.todayStale : null,
              pressed && canTapRefresh ? styles.pressed : null,
            ]}
            accessibilityRole={canTapRefresh ? "button" : "none"}
            accessibilityLabel={`Today, ${todayLabel.weekday} ${todayLabel.date}, ${
              todayBusy
                ? "updating weather"
                : `${tempValue}${feelsLikeText ? `, ${feelsLikeText}` : ""}, ${description}`
            }${canTapRefresh ? ", tap to refresh" : ""}`}
            accessibilityState={
              canTapRefresh
                ? { busy: todayBusy, disabled: todayBusy }
                : undefined
            }
            onPress={canTapRefresh ? onRefreshToday : undefined}
            disabled={!canTapRefresh || todayBusy}
          >
            <View style={styles.todayLeft}>
              <AppText style={styles.forecastWeekday}>
                {todayLabel.weekday}
              </AppText>
              <AppText
                style={[styles.forecastDate, { color: d.metricLabel }]}
              >
                {todayLabel.date}
              </AppText>
            </View>

            <View
              style={[
                styles.iconChip,
                { backgroundColor: weatherBadge.bg },
              ]}
            >
              <Ionicons
                name={condition.icon}
                size={22}
                color={weatherBadge.text}
              />
            </View>

            <View style={styles.todayRight}>
              <AppText style={styles.todayTemp}>
                {todayBusy ? "…" : tempValue}
              </AppText>

              {!todayBusy && feelsLikeText ? (
                <AppText
                  numberOfLines={2}
                  style={[styles.todaySubtext, { color: d.metricLabel }]}
                >
                  {feelsLikeText}
                </AppText>
              ) : null}

              <View
                style={[
                  styles.inlinePill,
                  {
                    backgroundColor: weatherBadge.bg,
                    borderColor: weatherBadge.border,
                  },
                ]}
              >
                <AppText
                  numberOfLines={1}
                  style={[
                    styles.inlinePillText,
                    { color: weatherBadge.text },
                  ]}
                >
                  {description}
                </AppText>
              </View>
            </View>
          </Pressable>
        )}
      </View>

      {/* NEXT 4 DAYS PREDICTION */}
      <View style={[styles.sectionBlock, { borderTopColor: d.gridBorder }]}>
        <AppText style={[styles.sectionTag, { color: d.metricLabel }]}>
          Next 4 days prediction
        </AppText>

        <View
          style={[
            styles.forecastList,
            isTablet ? styles.forecastListTablet : null,
          ]}
        >
          {forecastError ? (
            <View
              style={[
                styles.forecastErrorRow,
                {
                  borderColor: colors.error,
                  backgroundColor: d.batIconBgCutoff,
                },
              ]}
            >
              <Ionicons
                name="warning-outline"
                size={20}
                color={colors.errorDark}
              />
              <AppText
                style={[
                  styles.forecastErrorText,
                  { color: colors.errorDark },
                ]}
              >
                {forecastError}
              </AppText>
            </View>
          ) : forecastLoading || !forecast ? (
            [0, 1, 2, 3].map((key) => (
              <View
                key={`skeleton-${key}`}
                style={[
                  styles.forecastRowItem,
                  isTablet ? styles.forecastRowTablet : null,
                  { borderColor: d.gridBorder },
                ]}
              >
                <AppText style={styles.forecastSkeletonDay}>—</AppText>
                <AppText
                  style={[
                    styles.forecastSkeletonWindow,
                    { color: d.metricLabel },
                  ]}
                >
                  —
                </AppText>
              </View>
            ))
          ) : (
            forecast.upcoming.slice(0, 4).map((day) => {
              const peak = isPeakDay(day.solarOutlook);

              const pillStyle =
                day.solarOutlook === "High"
                  ? styles.forecastPillHigh
                  : day.solarOutlook === "Moderate"
                    ? styles.forecastPillModerate
                    : styles.forecastPillLow;

              const pillTextStyle =
                day.solarOutlook === "High"
                  ? styles.forecastPillTextHigh
                  : day.solarOutlook === "Moderate"
                    ? styles.forecastPillTextModerate
                    : styles.forecastPillTextLow;

              const dayBadge = getWeatherBadgePalette(
                day.peakSeverity,
                day.peakDescription,
                colors,
              );

              return (
                <View
                  key={day.date}
                  style={[
                    styles.forecastRowItem,
                    isTablet ? styles.forecastRowTablet : null,
                    {
                      borderColor: peak ? d.cardBorder : d.gridBorder,
                      paddingHorizontal: isNarrow ? 8 : 10,
                      gap: isNarrow ? 6 : 8,
                    },
                  ]}
                  accessibilityRole="none"
                  accessibilityLabel={`${day.weekday} ${day.dateLabel}, ${day.tempMax} degrees Celsius, feels like ${day.feelsLikeMax} degrees Celsius, ${day.peakDescription}${day.peakSubtext ? `, ${day.peakSubtext}` : ""}, ${day.solarOutlook} sun${day.tempFlag ? `, ${day.tempFlag}` : ""}`}
                >
                  <View
                    style={[
                      styles.forecastDateCol,
                      { minWidth: isNarrow ? 42 : 48 },
                    ]}
                  >
                    <AppText style={styles.forecastWeekday}>
                      {day.weekday}
                    </AppText>
                    <AppText
                      style={[
                        styles.forecastDate,
                        { color: d.metricLabel },
                      ]}
                    >
                      {day.dateLabel}
                    </AppText>
                  </View>

                  <View
                    style={[
                      isNarrow ? styles.iconChipCompact : styles.iconChip,
                      { backgroundColor: dayBadge.bg },
                    ]}
                  >
                    <Ionicons
                      name={
                        day.peakIcon as keyof typeof Ionicons.glyphMap
                      }
                      size={22}
                      color={dayBadge.text}
                    />
                  </View>

                  <View style={styles.forecastMiddle}>
                    <AppText style={styles.forecastTemp}>
                      {`${day.tempMax}°C`}
                      <AppText
                        style={[
                          styles.forecastTempFeels,
                          { color: d.metricLabel },
                        ]}
                      >
                        {` / Feels ${day.feelsLikeMax}°C`}
                      </AppText>
                    </AppText>

                    <AppText
                      numberOfLines={1}
                      style={[
                        styles.forecastClass,
                        { color: d.metricLabel },
                      ]}
                    >
                      {day.peakDescription}
                    </AppText>

                    {day.peakSubtext ? (
                      <AppText
                        numberOfLines={1}
                        style={[
                          styles.forecastSubtext,
                          { color: d.metricLabel },
                        ]}
                      >
                        {day.peakSubtext}
                      </AppText>
                    ) : null}
                  </View>

                  <View style={styles.forecastRightPills}>
                    <View style={[styles.statusPill, pillStyle]}>
                      <AppText
                        style={[styles.statusText, pillTextStyle]}
                      >
                        {day.solarOutlook}
                      </AppText>
                    </View>

                    {day.tempFlag ? (
                      <View style={styles.tempFlagRow}>
                        {day.tempFlag === "hot" ||
                        day.tempFlag === "both" ? (
                          <View
                            style={[
                              styles.tempFlagPill,
                              styles.tempFlagHot,
                            ]}
                          >
                            <AppText style={styles.tempFlagHotText}>
                              HOT
                            </AppText>
                          </View>
                        ) : null}

                        {day.tempFlag === "cold" ||
                        day.tempFlag === "both" ? (
                          <View
                            style={[
                              styles.tempFlagPill,
                              styles.tempFlagCool,
                            ]}
                          >
                            <AppText
                              style={[
                                styles.tempFlagCoolText,
                                { color: d.metricLabel },
                              ]}
                            >
                              COLD
                            </AppText>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </View>
      </View>

      {/* FOOTER — Matches PvCard tempRow / AcLoadCard footer */}
      <View
        style={[
          styles.footerBox,
          {
            backgroundColor: d.loadFooterBg,
            borderColor: d.loadFooterBorder,
          },
        ]}
      >
        {!hasWeatherError ? (
          <View style={styles.footerLocationRow}>
            <Ionicons
              name="location-outline"
              size={14}
              color={d.metricLabel}
            />
            <AppText
              numberOfLines={2}
              style={[
                styles.footerLocationText,
                { color: d.metricLabel },
              ]}
            >
              {`${todayLocationLabel} • Updated ${
                todayAgeLabel ??
                (forecast
                  ? formatClockTime(new Date(forecast.fetchedAt))
                  : "—")
              }`}
            </AppText>
          </View>
        ) : null}

        {outsideScope && !hasWeatherError ? (
          <View style={styles.footerScopeNotice}>
            <Ionicons
              name="warning-outline"
              size={13}
              color={colors.warning}
            />
            <AppText
              style={[
                styles.footerScopeText,
                { color: d.metricLabel },
              ]}
            >
              {outsideScopeNotice()}
            </AppText>
          </View>
        ) : null}

        {todayStale && weather ? (
          <AppText style={styles.footerStaleText}>
            {`Offline — last update ${todayAgeLabel ?? "unknown"}`}
          </AppText>
        ) : null}

        {forecast && !forecastError ? (
          <AppText
            style={[
              styles.footerSummaryText,
              { color: d.cardBorder },
            ]}
          >
            {peakSummary}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 2,
      padding: 14,
      gap: 10,
      width: "100%",
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 8,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
      minWidth: 0,
    },
    iconChip: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    iconChipCompact: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    headerText: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
    },
    title: {
      fontSize: 12,
      fontWeight: "800",
    },
    valueRow: {
      flexDirection: "row",
      alignItems: "baseline",
      flexWrap: "wrap",
    },
    value: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.text,
      fontVariant: ["tabular-nums"],
    },
    subValue: {
      fontSize: 12,
      fontWeight: "600",
      flexShrink: 1,
    },
    statusPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: "transparent",
      flexShrink: 0,
      maxWidth: "44%",
    },
    statusText: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "capitalize",
    },
    sectionBlock: {
      borderTopWidth: 1,
      paddingTop: 8,
      gap: 8,
    },
    sectionTag: {
      fontSize: 10,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.3,
    },
    todayCard: {
      width: "100%",
      minHeight: 64,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1.5,
      borderRadius: 12,
      paddingVertical: 10,
    },
    todayStale: {
      opacity: 0.6,
    },
    pressed: {
      opacity: 0.75,
    },
    todayLeft: {
      flexShrink: 0,
      minWidth: 50,
      gap: 2,
    },
    todayRight: {
      flex: 1,
      minWidth: 0,
      alignItems: "flex-end",
      gap: 2,
    },
    todayTemp: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "800",
      lineHeight: 22,
      fontVariant: ["tabular-nums"],
    },
    todaySubtext: {
      fontSize: 11,
      fontWeight: "600",
      textAlign: "right",
      lineHeight: 15,
    },
    inlinePill: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      borderWidth: 1,
      maxWidth: "100%",
    },
    inlinePillText: {
      fontSize: 10,
      fontWeight: "700",
      textTransform: "capitalize",
    },
    errorState: {
      width: "100%",
      alignItems: "center",
      borderWidth: 1.5,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      gap: 8,
    },
    errorTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "800",
      textAlign: "center",
    },
    errorMessage: {
      fontSize: 12,
      fontWeight: "500",
      textAlign: "center",
      lineHeight: 16,
    },
    errorActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 2,
    },
    errorPrimaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 40,
      justifyContent: "center",
    },
    errorPrimaryText: {
      color: colors.onPrimary,
      fontSize: 11,
      fontWeight: "700",
    },
    errorSecondaryBtn: {
      borderWidth: 1.5,
      borderColor: colors.primary,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 40,
      justifyContent: "center",
    },
    errorSecondaryText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "700",
    },
    errorDisabled: {
      opacity: 0.5,
    },
    forecastList: {
      width: "100%",
      flexDirection: "column",
      gap: 8,
    },
    forecastListTablet: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    forecastRowItem: {
      width: "100%",
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderRadius: 12,
      paddingVertical: 8,
    },
    forecastRowTablet: {
      width: "auto",
      flexBasis: "48%",
      flexGrow: 1,
    },
    forecastDateCol: {
      flexShrink: 0,
      gap: 2,
    },
    forecastWeekday: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
      lineHeight: 16,
    },
    forecastDate: {
      fontSize: 10,
      fontWeight: "600",
      lineHeight: 14,
    },
    forecastMiddle: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    forecastTemp: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
      lineHeight: 16,
      fontVariant: ["tabular-nums"],
    },
    forecastTempFeels: {
      fontSize: 11,
      fontWeight: "600",
    },
    forecastClass: {
      fontSize: 11,
      fontWeight: "600",
      textTransform: "capitalize",
    },
    forecastSubtext: {
      fontSize: 10,
      fontWeight: "500",
      opacity: 0.85,
    },
    forecastRightPills: {
      alignItems: "flex-end",
      flexShrink: 0,
      gap: 4,
    },
    forecastPillHigh: {
      backgroundColor: colors.primary,
    },
    forecastPillModerate: {
      backgroundColor: colors.secondary,
    },
    forecastPillLow: {
      backgroundColor: colors.error,
    },
    forecastPillTextHigh: {
      color: colors.onPrimary,
    },
    forecastPillTextModerate: {
      color: colors.text,
    },
    forecastPillTextLow: {
      color: colors.onPrimary,
    },
    tempFlagRow: {
      flexDirection: "row",
      gap: 4,
    },
    tempFlagPill: {
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    tempFlagHot: {
      backgroundColor: colors.warning,
    },
    tempFlagCool: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: colors.border,
    },
    tempFlagHotText: {
      color: colors.text,
      fontSize: 10,
      fontWeight: "700",
    },
    tempFlagCoolText: {
      fontSize: 10,
      fontWeight: "700",
    },
    forecastErrorRow: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
    },
    forecastErrorText: {
      fontSize: 11,
      fontWeight: "600",
      flex: 1,
    },
    forecastSkeletonDay: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
      width: 44,
    },
    forecastSkeletonWindow: {
      flex: 1,
      fontSize: 11,
      fontWeight: "600",
    },
    footerBox: {
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 4,
    },
    footerLocationRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    footerLocationText: {
      fontSize: 11,
      fontWeight: "600",
      flex: 1,
      lineHeight: 15,
    },
    footerScopeNotice: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 5,
      marginTop: 2,
    },
    footerScopeText: {
      fontSize: 11,
      fontWeight: "500",
      flex: 1,
      lineHeight: 15,
    },
    footerStaleText: {
      color: colors.errorDark,
      fontSize: 11,
      fontWeight: "700",
    },
    footerSummaryText: {
      fontSize: 11,
      fontWeight: "700",
      lineHeight: 16,
    },
  });

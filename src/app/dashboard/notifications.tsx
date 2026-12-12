import { Ionicons } from "@expo/vector-icons";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";

import Copyright from "@/components/ui/Copyright";

import NavBar from "@/components/layout/Navbar";

import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";

import { DropdownModal, RadioOptionRow, TintedOptionRow } from "@/components/ui/DropdownModal";

import NotificationCard, {
  NotificationCardData,
  NotificationType,
} from "@/components/NotificationCard";

import Pagination from "@/components/ui/Pagination";

import AppText from "@/components/ui/AppText";

import EmptyState from "@/components/ui/EmptyState";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import { useSafeAsync } from "@/hooks/useSafeAsync";
import { useSilentRetry } from "@/hooks/useSilentRetry";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useScreenPadding } from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";

import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { stopAlertVibration } from "@/services/alertVibration";
import { isNotificationType } from "@/types/notifications";
import { useTranslation } from "react-i18next";

type TimeFilter =
  | "All"
  | "Last Hour"
  | "Today"
  | "This Week"
  | "This Year";

type NotificationData = NotificationCardData & {
  timestamp: number;
};

// ============================================================
// PAGE-TURN SCROLL
// ============================================================

// Same glide as the dashboard home quick-nav button
// (Electronics Recommendation): fixed 1.5s cubic in-out
// drive to the very top whenever Prev/Next turns the page.
const PAGE_TURN_SCROLL_MS = 1500;

export default function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const colors = useAppColors();

  // Responsive gutter: 16/20/24 by phone width (UI-STANDARDS.md).
  const screenPadding = useScreenPadding();

  // Locale-aware date/time formatting (format only per policy).
  const localeTag =
    i18n.language === "fil"
      ? "fil-PH"
      : i18n.language === "ceb"
        ? "ceb-PH"
        : "en-US";

  // Display map: filter codes stay backend-bound English;
  // only the rendered label translates.
  const timeLabel = (option: TimeFilter): string =>
    option === "Last Hour"
      ? t("dashboard.notifications.timeLastHour")
      : option === "Today"
        ? t("dashboard.notifications.timeToday")
        : option === "This Week"
          ? t("dashboard.notifications.timeThisWeek")
          : option === "This Year"
            ? t("dashboard.notifications.timeThisYear")
            : t("dashboard.notifications.timeAll");

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  const [timeFilter, setTimeFilter] =
    useState<TimeFilter>("All");

  const [typeFilter, setTypeFilter] =
    useState<"All" | NotificationType>("All");

  const [timeModalVisible, setTimeModalVisible] =
    useState(false);

  const [typeModalVisible, setTypeModalVisible] =
    useState(false);

  // ============================================
  // PAGINATION
  // ============================================

  const [currentPage, setCurrentPage] =
    useState(1);

  const notificationsPerPage = 10;

  // ==========================================================
  // PAGE-TURN SCROLL TARGETS
  //
  // Mirrors the dashboard home quick-nav mechanism: an
  // Animated.Value drives the ScrollView so page turns
  // glide to the very top over PAGE_TURN_SCROLL_MS.
  // ==========================================================

  const scrollRef =
    useRef<ScrollViewInstance>(null);

  const scrollToTop =
    useScrollToTopController(scrollRef);

  const scrollYRef =
    useRef(0);

  // Stable Animated.Value without render-phase ref access
  // (react-hooks/refs). useState lazy init keeps one instance
  // across renders; identical behavior for OTA preview builds.
  const [scrollOffset] = useState(
    () => new Animated.Value(0),
  );

  // Drive the ScrollView with the animated value so the
  // scroll transition runs for a fixed duration.
  useEffect(() => {
    const scrollListenerId =
      scrollOffset.addListener(
        ({ value }) => {
          scrollRef.current?.scrollTo({
            y: value,
            animated: false,
          });
        },
      );

    return () => {
      scrollOffset.removeListener(
        scrollListenerId,
      );
    };
  }, [scrollOffset]);

  // ============================================
  // LOAD CURRENT USER'S NOTIFICATIONS
  // ============================================

  const loadNotifications =
    async (): Promise<NotificationData[]> => {
      const user = await getAuthenticatedUserSafe();

      if (!user) {
        return [];
      }

      const { data, error } = await supabase
        .from("notifications")
        .select(
          "notif_id, user_id, title, description, type, read, created_at",
        )
        .eq("user_id", user.id)
        .order("created_at", {
          ascending: false,
        });

      if (error) {
        throw new Error("load failed");
      }

      // Dedupe by content + type (title + description + kind),
      // keeping the newest row — but only within a short
      // window. Rule refires can store near-identical rows
      // seconds apart and those must collapse; genuinely
      // distinct occurrences, including Normal vs Alert,
      // render separately so history is never silently lost.
      const seen = new Map<string, number>();
      const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

      const formattedNotifications: NotificationData[] =
        (data ?? [])
          .map((notification): NotificationData | null => {
            // Keep runtime classification honest. The shared
            // contract has only Normal ("normal") and Alert
            // ("alert"); do not silently render bad data as
            // Normal.
            if (!isNotificationType(notification.type)) {
              console.warn(
                "Ignoring notification with unsupported type:",
                notification.type,
              );
              return null;
            }

            const dateObject = new Date(
              notification.created_at,
            );

            return {
              id: notification.notif_id,
              title: notification.title,
              message: notification.description,

              date: dateObject.toLocaleDateString(
                localeTag,
                {
                  month: "short",
                  day: "2-digit",
                  year: "numeric",
                },
              ),

              time: dateObject.toLocaleTimeString(
                localeTag,
                {
                  hour: "2-digit",
                  minute: "2-digit",
                },
              ),

              type: notification.type,

              isRead: notification.read,

              timestamp: dateObject.getTime(),
            };
          })
          .filter(
            (notification): notification is NotificationData =>
              notification !== null,
          )
          .filter((notification) => {
            const key = `${notification.type}|||${notification.title}|||${notification.message}`;
            // Iteration order is newest-first (query orders by
            // created_at desc), so the stored stamp is always
            // the newer occurrence.
            const lastSeen = seen.get(key);

            if (
              lastSeen !== undefined &&
              notification.timestamp >=
                lastSeen - DEDUPE_WINDOW_MS
            ) {
              return false;
            }

            seen.set(key, notification.timestamp);
            return true;
          });

      return formattedNotifications;
    };

  const {
    data: loadedNotifications,
    error: loadError,
    loading: isLoading,
    attempt: loadAttempt,
    retry: retryLoad,
    refresh: refreshNotifications,
  } = useSafeAsync(loadNotifications, [i18n.language]);

  // Pull-to-refresh re-runs the same query. No cooldown —
  // the shared hook collapses repeat pulls into one fetch.
  const {
    refreshing: notificationsRefreshing,
    onRefresh: onNotificationsRefresh,
  } = usePullToRefresh(refreshNotifications);

  useTableRealtimeRefresh({
    table: "notifications",
    topic: "dashboard-notifications",
    onRefresh: refreshNotifications,
  });

  // Optimistic read-all: flips the list instantly on tap;
  // the refetch after a successful update is authoritative
  // and clears the override when fresh rows arrive.
  const [readOverride, setReadOverride] =
    useState(false);
  const [isMarkingRead, setIsMarkingRead] =
    useState(false);
  const [markError, setMarkError] = useState("");

  const firstLoad = useRef(true);

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }

    setReadOverride(false);
  }, [loadedNotifications]);

  const notifications = useMemo(() => {
    const base = loadedNotifications ?? [];

    return readOverride
      ? base.map((notification) => ({
          ...notification,
          isRead: true,
        }))
      : base;
  }, [loadedNotifications, readOverride]);

  const hasLoadedData = notifications.length > 0;
  const showList =
    hasLoadedData || (!isLoading && !loadError);

  useSilentRetry({
    attempts: loadAttempt,
    onRetry: retryLoad,
    enabled: !!loadError && !hasLoadedData,
  });

  // ============================================
  // TOTAL NOTIFICATIONS
  // ============================================

  const totalNotifications =
    notifications.length;

  // ============================================
  // FILTER NOTIFICATIONS
  // ============================================

  const filteredNotifications = useMemo(() => {
    let result = [...notifications];

    if (typeFilter !== "All") {
      result = result.filter(
        (notification) =>
          notification.type === typeFilter,
      );
    }

    const now = new Date();

    if (timeFilter === "Today") {
      const startOfDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );

      result = result.filter(
        (notification) =>
          notification.timestamp >=
          startOfDay.getTime(),
      );
    }

    if (timeFilter === "Last Hour") {
      result = result.filter(
        (notification) =>
          notification.timestamp >=
          now.getTime() - 60 * 60 * 1000,
      );
    }

    if (timeFilter === "This Week") {
      const startOfWeek = new Date(now);

      startOfWeek.setDate(
        now.getDate() - now.getDay(),
      );

      startOfWeek.setHours(0, 0, 0, 0);

      result = result.filter(
        (notification) =>
          notification.timestamp >=
          startOfWeek.getTime(),
      );
    }

    if (timeFilter === "This Year") {
      const startOfYear = new Date(
        now.getFullYear(),
        0,
        1,
      );

      result = result.filter(
        (notification) =>
          notification.timestamp >=
          startOfYear.getTime(),
      );
    }

    return result.sort(
      (a, b) => b.timestamp - a.timestamp,
    );
  }, [
    notifications,
    timeFilter,
    typeFilter,
  ]);

  // ============================================
  // PAGINATION CALCULATIONS
  // ============================================

  const totalPages = Math.ceil(
    filteredNotifications.length /
      notificationsPerPage,
  );

  const pageStart =
    (currentPage - 1) *
    notificationsPerPage;

  const currentPageNotifications =
    totalPages === 0
      ? []
      : filteredNotifications.slice(
          pageStart,
          pageStart + notificationsPerPage,
        );

  const displayCurrentPage =
    totalPages === 0 ? 0 : currentPage;

  // ============================================
  // RECENT / EARLIER
  // ============================================

  const recentNotifications =
    currentPageNotifications.filter(
      (notification) =>
        !notification.isRead,
    );

  const earlierNotifications =
    currentPageNotifications.filter(
      (notification) =>
        notification.isRead,
    );

  // ============================================
  // FILTER HANDLERS
  // ============================================

  const handleTimeFilter = (
    value: TimeFilter,
  ) => {
    setTimeFilter(value);
    setCurrentPage(1);
    setTimeModalVisible(false);
  };

  const handleTypeFilter = (
    value: "All" | NotificationType,
  ) => {
    setTypeFilter(value);
    setCurrentPage(1);
    setTypeModalVisible(false);
  };

  // ============================================
  // PAGE TURN
  //
  // Glide to the very top on the CURRENT page first with
  // the same 1.5s cubic in-out curve as the dashboard home
  // quick-nav button, then swap the page content on
  // arrival — so the user never sees the new page jump in
  // at the bottom. Seeded from the live offset so the
  // glide starts exactly where the user left off.
  // ============================================

  const goToPage = (
    direction: "prev" | "next",
  ) => {
    scrollOffset.stopAnimation();

    scrollOffset.setValue(
      scrollYRef.current,
    );

    Animated.timing(scrollOffset, {
      toValue: 0,
      duration: PAGE_TURN_SCROLL_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      // Runs on arrival (and on interruption by a newer
      // tap, so rapid taps still step once per tap).
      setCurrentPage((page) =>
        direction === "prev"
          ? Math.max(1, page - 1)
          : Math.min(totalPages, page + 1),
      );
    });
  };

  // ============================================
  // TYPE LABEL
  // ============================================

  const getTypeLabel = () => {
    switch (typeFilter) {
      case "normal":
        return t("dashboard.notifications.typeNormal");

      case "alert":
        return t("dashboard.notifications.typeAlert");

      default:
        return t("dashboard.notifications.typeAll");
    }
  };

  // ============================================
  // TYPE ICON
  // ============================================

  const getTypeIcon =
    (): keyof typeof Ionicons.glyphMap => {
      switch (typeFilter) {
        case "normal":
          return "notifications-outline";

        case "alert":
          return "alert-circle-outline";

        default:
          return "list-outline";
      }
    };

  // ============================================
  // MARK ALL AS READ
  // ============================================

  const handleMarkAsRead = async () => {
    if (isMarkingRead) {
      return;
    }

    setMarkError("");
    setIsMarkingRead(true);
    setReadOverride(true);

    try {
      const user = await getAuthenticatedUserSafe();

      if (!user) {
        throw new Error(t("common.authRequired"));
      }

      const { error } = await supabase
        .from("notifications")
        .update({ read: true })
        .eq("user_id", user.id)
        .eq("read", false);

      if (error) {
        throw new Error(error.message);
      }

      // Mark-as-read is the user's explicit silence switch:
      // the update succeeded, so stop the alert buzz now
      // rather than waiting on any re-check.
      stopAlertVibration();

      retryLoad();
    } catch (thrown) {
      const message =
        thrown instanceof Error
          ? thrown.message
          : t("dashboard.notifications.markFailed");

      console.error(
        "Error marking notifications as read:",
        message,
      );

      // Revert the optimistic flip so the list shows the
      // true server state, and tell the user it failed.
      setReadOverride(false);
      setMarkError(
        t("dashboard.notifications.markError"),
      );
    } finally {
      setIsMarkingRead(false);
    }
  };

  // ============================================
  // RENDER
  // ============================================

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      {/* Fixed Navbar */}
      <NavBar />

      <PullRefreshScroll
        scrollRef={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenPadding },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={(event) => {
          scrollYRef.current =
            event.nativeEvent.contentOffset.y;

          scrollToTop.reportScroll(event);
        }}
        scrollEventThrottle={16}
        refreshing={notificationsRefreshing}
        onRefresh={onNotificationsRefresh}
        refreshLabel={t(
          "dashboard.common.pullToRefresh",
        )}
        refreshTint={colors.primary}
        testID="pull-scroll"
      >
        {/* Header */}
        <ScreenHeaderCard
          title={t("dashboard.notifications.title")}
          subtitle={t("dashboard.notifications.subtitle")}
        />

        {/* Total Notifications */}
        <View style={styles.totalContainer}>
          <AppText
            variant="caption"
            style={styles.totalText}
          >
            {t("dashboard.notifications.total")}{" "}

            <AppText
              style={styles.totalNumber}
            >
              {totalNotifications}
            </AppText>
          </AppText>
        </View>

        {/* Filters */}
        <View style={styles.controlsContainer}>
          {/* Time Dropdown */}
          <View style={styles.dropdownWrapper}>
            <Pressable
              style={styles.dropdownButton}
              onPress={() => {
                setTimeModalVisible(true);

                setTypeModalVisible(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={t("dashboard.notifications.timeRange")}
              accessibilityState={{
                expanded: timeModalVisible,
              }}
            >
              <Ionicons
                name="time-outline"
                size={19}
                color={colors.accentContent}
              />

              <AppText
                variant="caption"
                style={styles.dropdownButtonText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {timeLabel(timeFilter)}
              </AppText>

              <Ionicons
                name="chevron-down-outline"
                size={18}
                color={colors.accentContent}
              />
            </Pressable>
          </View>

          {/* Type Dropdown */}
          <View style={styles.dropdownWrapper}>
            <Pressable
              style={styles.dropdownButton}
              onPress={() => {
                setTypeModalVisible(true);

                setTimeModalVisible(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={t("dashboard.notifications.notificationType")}
              accessibilityState={{
                expanded: typeModalVisible,
              }}
            >
              <Ionicons
                name={getTypeIcon()}
                size={19}
                color={
                  typeFilter === "alert"
                    ? colors.error
                    : colors.accentContent
                }
              />

              <AppText
                variant="caption"
                style={styles.dropdownButtonText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {getTypeLabel()}
              </AppText>

              <Ionicons
                name="chevron-down-outline"
                size={18}
                color={colors.accentContent}
              />
            </Pressable>
          </View>
        </View>

        {markError ? (
          <AppText
            variant="caption"
            style={styles.markReadError}
            accessibilityRole="alert"
          >
            {markError}
          </AppText>
        ) : null}

        {/* Loading / Error */}
        {isLoading && !hasLoadedData && (
          <View style={styles.statusBlock}>
            <ActivityIndicator
              size="large"
              color={colors.accentContent}
            />
          </View>
        )}

        {/* Recent */}
        {showList &&
          recentNotifications.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons
                name="notifications-outline"
                size={dashboardDimensions.iconSize}
                color={colors.accentContent}
              />

              <AppText
                variant="body"
                style={styles.sectionTitle}
              >
                {t("dashboard.notifications.recent")}
              </AppText>

              <View style={styles.countPill}>
                <AppText
                  variant="caption"
                  style={styles.countPillText}
                >
                  {recentNotifications.length}
                </AppText>
              </View>

              {/* Mark as Read: pill beside Recent; recent notifications only */}
              <Pressable
                style={[
                  styles.markReadButton,
                  isMarkingRead &&
                    styles.markReadButtonDisabled,
                ]}
                onPress={handleMarkAsRead}
                disabled={isMarkingRead}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.notifications.markAllAsRead")}
                accessibilityState={{
                  disabled: isMarkingRead,
                }}
              >
                <Ionicons
                  name="checkmark-done-outline"
                  size={17}
                  color={colors.onPrimary}
                />

                <AppText
                  variant="caption"
                  style={styles.markReadText}
                  numberOfLines={1}
                >
                  {isMarkingRead
                    ? t("dashboard.notifications.marking")
                    : t("dashboard.notifications.markAsRead")}
                </AppText>
              </Pressable>
            </View>

            <View
              style={styles.notificationList}
            >
              {recentNotifications.map(
                (notification) => (
                  <NotificationCard
                    key={notification.id}
                    notification={notification}
                    compact
                  />
                ),
              )}
            </View>
          </View>
        )}

        {/* Earlier */}
        {showList &&
          earlierNotifications.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons
                name="time-outline"
                size={dashboardDimensions.iconSize}
                color={colors.textSecondary}
              />

              <AppText
                variant="body"
                style={styles.sectionTitle}
              >
                {t("dashboard.notifications.earlier")}
              </AppText>

              <View
                style={[
                  styles.countPill,
                  styles.countPillMuted,
                ]}
              >
                <AppText
                  variant="caption"
                  style={styles.countPillTextMuted}
                >
                  {earlierNotifications.length}
                </AppText>
              </View>
            </View>

            <View
              style={styles.notificationList}
            >
              {earlierNotifications.map(
                (notification) => (
                  <NotificationCard
                    key={notification.id}
                    notification={notification}
                    compact
                  />
                ),
              )}
            </View>
          </View>
        )}

        {/* Empty State */}
        {showList &&
          currentPageNotifications.length === 0 && (
            <EmptyState
              icon="notifications-off-outline"
              title={t("dashboard.notifications.noNotifications")}
              description={t("dashboard.notifications.noNotificationsDesc")}
            />
          )}

        {/* Pagination - Always Visible */}
        <Pagination
          currentPage={displayCurrentPage}
          totalPages={totalPages}
          onPrevious={() =>
            goToPage("prev")
          }
          onNext={() =>
            goToPage("next")
          }
        />

        <Copyright />
      </PullRefreshScroll>

      {/* ========================================================
          TIME RANGE MODAL
      ======================================================== */}
      <DropdownModal
        visible={timeModalVisible}
        title={t("dashboard.notifications.timeRange")}
        onClose={() =>
          setTimeModalVisible(false)
        }
      >
        {(
          [
            "All",
            "Last Hour",
            "Today",
            "This Week",
            "This Year",
          ] as TimeFilter[]
        ).map((option) => (
          <RadioOptionRow
            key={option}
            label={timeLabel(option)}
            selected={timeFilter === option}
            onPress={() =>
              handleTimeFilter(option)
            }
          />
        ))}
      </DropdownModal>

      {/* ========================================================
          NOTIFICATION TYPE MODAL
      ======================================================== */}
      <DropdownModal
        visible={typeModalVisible}
        title={t("dashboard.notifications.notificationType")}
        onClose={() =>
          setTypeModalVisible(false)
        }
      >
        {[
          {
            value: "All" as const,
            label: t("dashboard.notifications.typeAll"),
            icon: "list-outline" as const,
            color: colors.accentContent,
          },
          {
            value: "normal" as const,
            label: t("dashboard.notifications.typeNormal"),
            icon: "notifications-outline" as const,
            color: colors.accentContent,
          },
          {
            value: "alert" as const,
            label: t("dashboard.notifications.typeAlert"),
            icon: "alert-circle-outline" as const,
            color: colors.error,
          },
        ].map((option) => (
          <TintedOptionRow
            key={option.value}
            label={option.label}
            icon={option.icon}
            color={option.color}
            selected={
              typeFilter === option.value
            }
            onPress={() =>
              handleTypeFilter(
                option.value as
                  | "All"
                  | NotificationType,
              )
            }
          />
        ))}
      </DropdownModal>
    </ScreenContainer2>
  );
}

const dashboardDimensions =
  DashboardMedium.dashboard;

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    paddingTop: 20,
    paddingBottom: 24,
  },

  /* Total */

  totalContainer: {
    width: "100%",

    alignItems: "flex-end",

    marginBottom: 10,
  },

  totalText: {
    color: colors.textSecondary,
  },

  totalNumber: {
    color: colors.text,
    fontWeight: "700",
  },

  /* Controls */

  controlsContainer: {
    width: "100%",

    flexDirection: "row",

    alignItems: "center",

    flexWrap: "wrap",

    gap: dashboardDimensions.gap,

    marginBottom: 14,

    zIndex: 10,
  },

  dropdownWrapper: {
    position: "relative",

    flex: 1,

    flexBasis: 0,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,

    zIndex: 100,
  },

  dropdownButton: {
    width: "100%",
    minWidth: 0,
    height: DashboardMedium.touch.target,

    flexDirection: "row",

    alignItems: "center",

    flexShrink: 1,

    gap: 8,

    paddingHorizontal: 13,

    backgroundColor: colors.glass.white,

    borderWidth: 3,

    borderColor: colors.primary,

    borderRadius: 14,
  },

  dropdownButtonText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,

    color: colors.text,

    fontWeight: "600",
  },

  /* Mark as Read */

  markReadButton: {
    minHeight: DashboardMedium.touch.target,

    flexDirection: "row",

    alignItems: "center",

    justifyContent: "center",

    gap: 6,

    paddingHorizontal: 12,
    paddingVertical: 4,

    flexShrink: 1,
    maxWidth: "100%",

    backgroundColor: colors.primary,

    borderRadius: 999,
  },

  markReadText: {
    color: colors.onPrimary,

    fontWeight: "700",
    flexShrink: 1,
  },

  markReadButtonDisabled: {
    opacity: 0.5,
  },

  markReadError: {
    color: colors.errorDeep,
    textAlign: "center",
    marginTop: 8,
  },

  /* Sections */

  section: {
    width: "100%",
    marginBottom: dashboardDimensions.sectionSpacing,
  },

  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: dashboardDimensions.gap,
    marginBottom: 10,
  },

  sectionTitle: {
    color: colors.text,

    fontWeight: "700",

    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },

  countPill: {
    minWidth: 28,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: colors.primary,
  },

  countPillMuted: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.border,
  },

  countPillText: {
    color: colors.onPrimary,

    fontWeight: "700",
  },

  countPillTextMuted: {
    color: colors.textSecondary,

    fontWeight: "700",
  },

  /* Notification List */

  notificationList: {
    width: "100%",

    gap: dashboardDimensions.gap,

    zIndex: 1,
  },

  statusBlock: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
});
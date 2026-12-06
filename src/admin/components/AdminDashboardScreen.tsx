import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  StyleSheet,
  type ScrollViewInstance,
} from "react-native";

import Copyright from "@/components/ui/Copyright";
import PullRefreshScroll from "@/components/PullRefreshScroll";
import { DashboardMedium } from "@/constants/dashboardMedium";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useAppColors } from "@/hooks/useAppColors";

import AdminNavBarTop from "@/admin/components/AdminNavBarTop";
import AdminScreenContainer from "@/admin/components/AdminScreenContainer";
import AdminAnalyticsTab from "@/admin/components/AdminAnalyticsTab";
import AdminUsersTab from "@/admin/components/AdminUsersTab";
import AdminUserDetailModal from "@/admin/components/AdminUserDetailModal";
import {
  getAdminFleetHistory,
  getAdminFleetOverview,
  getAdminUsers,
  type AdminFleetHistoryPoint,
  type AdminFleetOverview,
  type AdminUser,
} from "@/services/adminService";
import type {
  AdminHistoryRange,
  AdminTab,
} from "@/admin/constants";

// ============================================================
// ADMIN DASHBOARD SCREEN (2 controlled tabs, read-only)
//
// Exactly the user-dashboard layout tokens: horizontal padding
// 16, section spacing 18, no extra `gap` (cards own margins).
// Single Analytics tab (ScreenHeaderCard + 4 AnalyticsPrototype-
// Cards) + Users tab. Pull-to-refresh + retry + poll cover
// overview, history, AND users. No bell, no dark mode.
// ============================================================

const POLL_INTERVAL_MS = 20_000;

type HistoryByRange = Partial<
  Record<AdminHistoryRange, AdminFleetHistoryPoint[]>
>;

export default function AdminDashboardScreen() {
  const colors = useAppColors();

  const [activeTab, setActiveTab] =
    useState<AdminTab>("analytics");

  const [range, setRange] =
    useState<AdminHistoryRange>(24);

  const [overview, setOverview] =
    useState<AdminFleetOverview | null>(null);
  const [historyByRange, setHistoryByRange] =
    useState<HistoryByRange>({});

  const [users, setUsers] =
    useState<AdminUser[] | null>(null);
  const [usersLoading, setUsersLoading] =
    useState(false);
  const [usersError, setUsersError] =
    useState<string | null>(null);
  const [usersDegraded, setUsersDegraded] =
    useState(false);

  const [selectedUser, setSelectedUser] =
    useState<AdminUser | null>(null);

  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] =
    useState(true);
  const [overviewError, setOverviewError] =
    useState<string | null>(null);
  const [historyError, setHistoryError] =
    useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const overviewRef =
    useRef<AdminFleetOverview | null>(null);
  const inFlightRef = useRef(false);

  // scroll-to-top parity with user ScreenContainer2
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToTop = useScrollToTopController(scrollRef);

  const history = historyByRange[range] ?? null;

  // latest range/activeTab without re-arming the interval
  const rangeRef = useRef(range);
  const tabRef = useRef(activeTab);

  useEffect(() => {
    rangeRef.current = range;
  }, [range]);

  useEffect(() => {
    tabRef.current = activeTab;
  }, [activeTab]);

  const loadOverview = useCallback(async () => {
    const result = await getAdminFleetOverview();

    if (result.data) {
      setOverview(result.data);
      overviewRef.current = result.data;
      setOverviewError(null);
      return true;
    }

    setOverviewError(result.error);
    if (overviewRef.current === null) setOverview(null);
    return false;
  }, []);

  const loadHistory = useCallback(
    async (nextRange: AdminHistoryRange, force = false) => {
      setHistoryLoading(true);

      try {
        const result = await getAdminFleetHistory(nextRange);

        if (result.data) {
          setHistoryByRange((prev) => ({
            ...prev,
            [nextRange]: result.data as AdminFleetHistoryPoint[],
          }));
          setHistoryError(null);
          return true;
        }

        setHistoryError(result.error);
        if (force) {
          setHistoryByRange((prev) => {
            const next = { ...prev };
            delete next[nextRange];
            return next;
          });
        }
        return false;
      } finally {
        setHistoryLoading(false);
      }
    },
    [],
  );

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);

    try {
      const result = await getAdminUsers();

      if (result.data) {
        setUsers(result.data);
        setUsersError(null);
        setUsersDegraded(result.degraded);
        return true;
      }

      setUsersError(result.error);
      setUsers(null);
      setUsersDegraded(result.degraded);
      return false;
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    const currentRange = rangeRef.current;

    setLoading(overviewRef.current === null);

    try {
      const tasks: Promise<boolean>[] = [
        loadOverview(),
        loadHistory(currentRange, true),
      ];

      if (tabRef.current === "users") {
        tasks.push(loadUsers());
      }

      const [overviewOk, historyOk] =
        await Promise.all(tasks);

      setStale(!overviewOk || !historyOk);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setHistoryLoading(false);
    }
  }, [loadOverview, loadHistory, loadUsers]);

  const refreshAllRef = useRef(refreshAll);

  useEffect(() => {
    refreshAllRef.current = refreshAll;
  }, [refreshAll]);

  // initial + polling (unchanged pattern from household)
  useEffect(() => {
    void refreshAllRef.current();

    const timer = setInterval(() => {
      const browserDocument = (
        globalThis as {
          document?: { visibilityState?: string };
        }
      ).document;

      const hidden =
        browserDocument?.visibilityState === "hidden";

      if (!hidden) void refreshAllRef.current();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, []);

  // range change: use cache if present, else fetch just history
  const handleRangeChange = useCallback(
    (nextRange: AdminHistoryRange) => {
      setRange(nextRange);

      if (!historyByRange[nextRange]) {
        void loadHistory(nextRange);
      }
    },
    [loadHistory, historyByRange],
  );

  const { refreshing, onRefresh } =
    usePullToRefresh(refreshAll);

  const handleRetry = () => {
    void refreshAll();
  };

  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    scrollToTop.reset();
    scrollToTop.scrollToTop();

    // users: lazy-load when first opening the Users tab
    if (tab === "users" && users === null) {
      void loadUsers();
    }
  };

  return (
    <AdminScreenContainer
      activeTab={activeTab}
      onTabChange={handleTabChange}
      scrollToTop={scrollToTop}
    >
      <AdminNavBarTop />

      <PullRefreshScroll
        scrollRef={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={scrollToTop.reportScroll}
        refreshing={refreshing}
        onRefresh={onRefresh}
        refreshLabel="Pull down to refresh"
        refreshTint={colors.primary}
        testID="admin-pull-scroll"
      >
        {activeTab === "analytics" ? (
          <AdminAnalyticsTab
            overview={overview}
            history={history}
            range={range}
            onRangeChange={handleRangeChange}
            loading={loading}
            historyLoading={historyLoading}
            error={overviewError ?? historyError}
            stale={stale}
            lastUpdated={overview?.last_updated ?? null}
            onRetry={handleRetry}
          />
        ) : null}

        {activeTab === "users" ? (
          <AdminUsersTab
            users={users}
            loading={usersLoading}
            error={usersError}
            degraded={usersDegraded}
            onRetry={handleRetry}
            onSelectUser={setSelectedUser}
          />
        ) : null}

        <Copyright />
      </PullRefreshScroll>

      <AdminUserDetailModal
        key={selectedUser?.id ?? "closed"}
        visible={selectedUser !== null}
        user={selectedUser}
        onClose={() => setSelectedUser(null)}
      />
    </AdminScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },

  scrollContent: {
    paddingHorizontal:
      DashboardMedium.dashboard.horizontalPadding,
    paddingTop: DashboardMedium.dashboard.sectionSpacing,
    paddingBottom: 24,
  },
});

import { router } from "expo-router";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import ActivityLogCard, {
  ActivityLogItem,
  ActivityLogType,
} from "@/components/ActivityLogCard";
import AppText from "@/components/ui/AppText";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { useTableRealtimeRefresh } from "@/hooks/useTableRealtimeRefresh";
import { Touch } from "@/constants/sizing";
import { Routes } from "@/constants/routes";
import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { useTranslation } from "react-i18next";

// Last-known recent activity survives tab unmounts. Realtime
// revalidation updates it only after a successfully read snapshot;
// transient query failures never erase the currently rendered list.
let persistedRecentActivity: ActivityLogItem[] = [];
let persistedRecentActivityUserId: string | null =
  null;

export default function ActivityCard() {
  const { t } = useTranslation();
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  const [activities, setActivities] =
    useState<ActivityLogItem[]>(
      () => persistedRecentActivity,
    );

  const [loading, setLoading] = useState(
    persistedRecentActivity.length === 0,
  );
  const [loadedSuccessfully, setLoadedSuccessfully] =
    useState(false);

  const requestIdRef = useRef(0);

  const loadRecentActivities = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);

    try {
      const user = await getAuthenticatedUserSafe();

      if (requestId !== requestIdRef.current) return;

      if (!user) {
        // A temporary session read failure is not proof that
        // activity was deleted; retain last-known data.
        return;
      }

      if (
        persistedRecentActivityUserId != null &&
        persistedRecentActivityUserId !== user.id
      ) {
        persistedRecentActivity = [];
        persistedRecentActivityUserId = null;
        setActivities([]);
      }

      const { data, error } = await supabase
        .from("activity_logs")
        .select(
          "act_id, title, description, type, created_at",
        )
        .eq("user_id", user.id)
        .order("created_at", {
          ascending: false,
        })
        .limit(5);

      if (requestId !== requestIdRef.current) return;

      if (error) {
        // Keep currently rendered + last-known entries.
        console.error(
          "Error loading recent activities:",
          error.message,
        );
        return;
      }

      const mappedActivities: ActivityLogItem[] = (
        data ?? []
      ).map((activity) => {
        const dateObject = new Date(
          activity.created_at,
        );

        const type: ActivityLogType =
          activity.type === "warning" ||
          activity.type === "error" ||
          activity.type === "critical"
            ? activity.type
            : "info";

        return {
          id: activity.act_id,
          type,
          title: activity.title,
          details: activity.description,
          date: dateObject.toLocaleDateString(
            "en-US",
            {
              month: "short",
              day: "2-digit",
              year: "numeric",
            },
          ),
          time: dateObject.toLocaleTimeString(
            "en-US",
            {
              hour: "2-digit",
              minute: "2-digit",
            },
          ),
        };
      });

      persistedRecentActivity = mappedActivities;
      persistedRecentActivityUserId = user.id;
      setActivities(mappedActivities);
      setLoadedSuccessfully(true);
    } catch (caught) {
      // Network/shape errors retain last-known content.
      if (requestId === requestIdRef.current) {
        console.error(
          "Error loading recent activities:",
          caught instanceof Error
            ? caught.message
            : caught,
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadRecentActivities);
  }, [loadRecentActivities]);

  useTableRealtimeRefresh({
    table: "activity_logs",
    topic: "dashboard-activity-card",
    onRefresh: loadRecentActivities,
  });

  return (
    <View>
      {/* Header */}
      <View style={styles.header}>
        <AppText
          variant="body"
          style={styles.title}
        >
          {t("activityCard.recentActivity")}
        </AppText>

        <Pressable
          onPress={() =>
            router.push(Routes.ACTIVITY_LOGS)
          }
          style={styles.viewAllButton}
          accessibilityRole="link"
          accessibilityLabel={t("activityCard.viewAllActivity")}
          hitSlop={8}
        >
          <AppText
            variant="caption"
            style={styles.viewAll}
          >
            {t("activityCard.viewAll")}
          </AppText>
        </Pressable>
      </View>

      {/* Activity List */}
      <View style={styles.list}>
        {activities.map((activity) => (
          <ActivityLogCard
            key={activity.id}
            item={activity}
            compact
          />
        ))}

        {activities.length === 0 && loading ? (
          <AppText variant="caption">
            Loading recent activity…
          </AppText>
        ) : null}

        {activities.length === 0 && !loading ? (
          <AppText variant="caption">
            {loadedSuccessfully
              ? "No recent activity."
              : "Unable to refresh recent activity."}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },

  title: {
    color: colors.text,
    fontWeight: "700",
    flex: 1,
    minWidth: 0,
  },

  viewAllButton: {
    minHeight: Touch.target,
    alignItems: "flex-end",
    justifyContent: "center",
    flexShrink: 0,
  },

  viewAll: {
    color: colors.onPrimary,
    fontWeight: "700",
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    overflow: "hidden",
  },

  list: {
    width: "100%",
    gap: 10,
  },
});
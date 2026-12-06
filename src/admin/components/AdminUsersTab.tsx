import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import AppInput from "@/components/ui/AppInput";
import AppText from "@/components/ui/AppText";
import EmptyState from "@/components/ui/EmptyState";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import UserAvatar from "@/components/ui/UserAvatar";
import { Touch } from "@/constants/sizing";
import {
  AdminTabError,
  AdminTabLoading,
} from "@/admin/components/AdminTabShared";
import {
  formatRelativeTime,
  isUserOnline,
  userDisplayName,
} from "@/admin/userData";
import type { AdminUser } from "@/services/adminService";
import { useAppColors } from "@/hooks/useAppColors";

// ============================================================
// ADMIN USERS TAB (read-only directory)
//
// ScreenHeaderCard + electronics card language
// (src/app/dashboard/electronics.tsx): `pluggedCard` shell,
// `guideItem` rows, 44px avatar, `statusBadge` role pill,
// `autoDetectBadge` "Read-only". Every row is a pressable that
// opens AdminUserDetailModal (profile + live snapshot + history).
// Users are fetched by the parent so pull-to-refresh + retry +
// polling all refresh the list.
// ============================================================

interface AdminUsersTabProps {
  users: AdminUser[] | null;
  loading: boolean;
  error: string | null;
  degraded: boolean;
  onRetry: () => void;
  onSelectUser: (user: AdminUser) => void;
}

const ADMIN_ROLES = new Set(["admin"]);

function formatJoined(iso: string | null): string | null {
  if (!iso) return null;

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  return `Joined ${date.toLocaleDateString([], {
    month: "short",
    year: "numeric",
  })}`;
}

export default function AdminUsersTab({
  users,
  loading,
  error,
  degraded,
  onRetry,
  onSelectUser,
}: AdminUsersTabProps) {
  const colors = useAppColors();
  const [query, setQuery] = useState("");

  const list = useMemo(() => users ?? [], [users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;

    return list.filter(
      (u) =>
        (u.username ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q),
    );
  }, [list, query]);

  if (loading && users === null) {
    return <AdminTabLoading />;
  }

  if (users === null) {
    return (
      <AdminTabError
        message={error || "No users available"}
        onRetry={onRetry}
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeaderCard
        title="Users"
        subtitle="Read-only household accounts and access."
      />

      <AppInput
        placeholder="Search users"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Search users"
        bottomGap={16}
      />

      {degraded ? (
        <View
          style={[
            styles.notice,
            {
              backgroundColor: "#FEF3C7",
              borderColor: "#F59E0B",
            },
          ]}
        >
          <Ionicons
            name="warning-outline"
            size={16}
            color="#92400E"
          />

          <AppText
            variant="caption"
            style={styles.noticeText}
          >
            Directory service not deployed — only your own
            account is visible. Apply the admin directory
            migration to list every user.
          </AppText>
        </View>
      ) : null}

      <View
        style={[
          styles.pluggedCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.primary,
          },
        ]}
      >
        {/* header row */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitleRow}>
            <Ionicons
              name="people-outline"
              size={16}
              color={colors.dashboard.cardBorder}
            />
            <AppText variant="caption" style={styles.sectionTitle}>
              All Users ({list.length})
            </AppText>
          </View>

          <View
            style={[
              styles.autoDetectBadge,
              { backgroundColor: "#E6F4EA" },
            ]}
          >
            <AppText
              variant="caption"
              style={styles.autoDetectText}
            >
              Read-only
            </AppText>
          </View>
        </View>

        {filtered.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title={query ? "No matching users" : "No users"}
            description={
              query
                ? "Try a different name or email."
                : "No users found."
            }
          />
        ) : (
          <View style={styles.list}>
            {filtered.map((u) => {
              const name = userDisplayName(u);
              const joined = formatJoined(u.created_at);
              const role = u.role || "household";
              const isAdmin = ADMIN_ROLES.has(role);
              const online = isUserOnline(u.device_status);
              const battery =
                u.battery_level == null
                  ? null
                  : Math.round(u.battery_level);

              return (
                <Pressable
                  key={u.id}
                  onPress={() => onSelectUser(u)}
                  accessibilityRole="button"
                  accessibilityLabel={`View details for ${name}`}
                  style={({ pressed }) => [
                    styles.guideItem,
                    {
                      backgroundColor: colors.surface,
                      borderColor:
                        colors.dashboard.cardBorder,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <UserAvatar
                    username={name}
                    photoUrl={null}
                    size={44}
                  />

                  <View style={styles.info}>
                    <AppText
                      variant="caption"
                      style={[
                        styles.name,
                        { color: colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {name}
                    </AppText>

                    {u.email || joined ? (
                      <AppText
                        variant="caption"
                        style={[
                          styles.meta,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {[u.email, joined]
                          .filter(Boolean)
                          .join(" · ")}
                      </AppText>
                    ) : null}

                    {u.last_recorded_at ? (
                      <AppText
                        variant="caption"
                        style={[
                          styles.meta,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        Last data{" "}
                        {formatRelativeTime(
                          u.last_recorded_at,
                        )}
                      </AppText>
                    ) : null}
                  </View>

                  <View style={styles.right}>
                    <View style={styles.statusLine}>
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor: online
                              ? "#16A34A"
                              : "#9CA3AF",
                          },
                        ]}
                      />

                      <AppText
                        variant="caption"
                        style={[
                          styles.statusText,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {battery == null
                          ? u.device_status ?? "—"
                          : `${battery}%`}
                      </AppText>
                    </View>

                    <View style={styles.roleRow}>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: isAdmin
                              ? "#FEF3C7"
                              : "#DCFCE7",
                          },
                        ]}
                      >
                        <AppText
                          variant="caption"
                          style={[
                            styles.statusBadgeText,
                            {
                              color: isAdmin
                                ? "#92400E"
                                : "#166534",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {role}
                        </AppText>
                      </View>

                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={colors.textSecondary}
                      />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%" },

  // electronics `pluggedCard`
  pluggedCard: {
    borderWidth: 2,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },

  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    flexShrink: 1,
  },

  // electronics `autoDetectBadge`
  autoDetectBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: "flex-start",
  },

  autoDetectText: {
    color: "#0B7A4B",
    fontSize: 12,
    fontWeight: "800",
  },

  list: { gap: 8 },

  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
  },

  noticeText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    color: "#92400E",
  },

  // electronics `guideItem`
  guideItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 16,
    padding: 10,
    minHeight: Touch.target,
  },

  pressed: { opacity: 0.75 },

  info: { flex: 1, minWidth: 0 },

  name: { fontSize: 12, fontWeight: "800" },

  meta: { fontSize: 12, marginTop: 1 },

  right: {
    alignItems: "flex-end",
    gap: 4,
    flexShrink: 0,
  },

  statusLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },

  statusText: { fontSize: 12, fontWeight: "700" },

  roleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  // electronics `statusBadge`
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },

  statusBadgeText: { fontSize: 12, fontWeight: "800" },
});

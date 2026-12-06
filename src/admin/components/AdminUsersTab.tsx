import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import AppInput from "@/components/ui/AppInput";
import AppText from "@/components/ui/AppText";
import EmptyState from "@/components/ui/EmptyState";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import UserAvatar from "@/components/ui/UserAvatar";
import {
  AdminTabError,
  AdminTabLoading,
} from "@/admin/components/AdminTabShared";
import type { AdminFleetUser } from "@/services/adminService";
import { useAppColors } from "@/hooks/useAppColors";

// ============================================================
// ADMIN USERS TAB (read-only)
//
// ScreenHeaderCard + electronics card language
// (src/app/dashboard/electronics.tsx): `pluggedCard` shell,
// `guideItem` rows, 44px avatar, `statusBadge` role pill,
// `autoDetectBadge` "Read-only". No edit/delete; no press.
// Users are fetched by the parent so pull-to-refresh +
// retry + polling all refresh the list.
// ============================================================

interface AdminUsersTabProps {
  users: AdminFleetUser[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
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
  onRetry,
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
              const name =
                u.username || u.email || u.id;
              const joined = formatJoined(u.created_at);
              const role = u.role || "user";
              const isAdmin = ADMIN_ROLES.has(role);

              return (
                <View
                  key={u.id}
                  style={[
                    styles.guideItem,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.dashboard.cardBorder,
                    },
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
                  </View>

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
                        { color: isAdmin ? "#92400E" : "#166534" },
                      ]}
                      numberOfLines={1}
                    >
                      {role}
                    </AppText>
                  </View>
                </View>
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

  // electronics `guideItem`
  guideItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 2,
    borderRadius: 16,
    padding: 10,
  },

  info: { flex: 1, minWidth: 0 },

  name: { fontSize: 12, fontWeight: "800" },

  meta: { fontSize: 12, marginTop: 1 },

  // electronics `statusBadge`
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },

  statusBadgeText: { fontSize: 12, fontWeight: "800" },
});

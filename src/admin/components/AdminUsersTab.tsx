import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import AnalyticsPrototypeCard from "@/components/AnalyticsPrototypeCard";
import AppText from "@/components/ui/AppText";
import EmptyState from "@/components/ui/EmptyState";
import {
  AdminTabError,
  AdminTabLoading,
} from "@/admin/components/AdminTabShared";
import {
  getAdminFleetUsers,
  type AdminFleetUser,
} from "@/services/adminService";
import { useAppColors } from "@/hooks/useAppColors";

// READ-ONLY admin Users screen. No edit/delete/add.
export default function AdminUsersTab({
  onRetry,
}: {
  onRetry: () => void;
}) {
  const colors = useAppColors();
  const [users, setUsers] = useState<AdminFleetUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const result = await getAdminFleetUsers();
      if (cancelled) return;
      if (result.data) {
        setUsers(result.data);
        setError(null);
      } else {
        setError(result.error);
        setUsers(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const list = useMemo(() => users ?? [], [users]);

  if (loading) return <AdminTabLoading />;
  if (!users) return <AdminTabError message={error || "No users available"} onRetry={onRetry} />;

  return (
    <View style={styles.container}>
      <AnalyticsPrototypeCard title="Users" icon="people-outline">
        {list.length === 0 ? (
          <EmptyState icon="people-outline" title="No users" description="No users found." />
        ) : (
          list.map((u) => (
            <View key={u.id} style={[styles.row, { borderColor: colors.dashboard.gridBorder }]}>
              <View style={styles.iconWrap}>
                <Ionicons name="person-circle-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.info}>
                <AppText variant="caption" style={{ color: colors.text, fontWeight: "800" }} numberOfLines={1}>
                  {u.username || u.email || u.id}
                </AppText>
                {u.email ? (
                  <AppText variant="caption" style={{ color: colors.textSecondary }} numberOfLines={1}>
                    {u.email}
                  </AppText>
                ) : null}
              </View>
              {u.role ? (
                <AppText variant="caption" style={{ color: colors.textSecondary }}>
                  {u.role}
                </AppText>
              ) : null}
            </View>
          ))
        )}
      </AnalyticsPrototypeCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", gap: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  iconWrap: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  info: { flex: 1, minWidth: 0 },
});

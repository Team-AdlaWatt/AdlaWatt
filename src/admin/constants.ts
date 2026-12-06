import { Ionicons } from "@expo/vector-icons";

export type AdminTab = "analytics" | "users";

export type AdminHistoryRange = 24 | 168 | 720;

export const ADMIN_TABS: readonly {
  value: AdminTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  accessibilityLabel: string;
}[] = [
  { value: "analytics", label: "Analytics", icon: "bar-chart-outline", accessibilityLabel: "Admin analytics" },
  { value: "users", label: "Users", icon: "people-outline", accessibilityLabel: "Admin users" },
] as const;

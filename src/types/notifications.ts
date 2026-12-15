export type NotificationType =
  | "normal"
  | "alert";

export const NOTIFICATION_TYPES = [
  "normal",
  "alert",
] as const satisfies readonly NotificationType[];

export function isNotificationType(
  value: unknown,
): value is NotificationType {
  return (
    value === "normal" ||
    value === "alert"
  );
}

export function isAlertNotification(
  value: unknown,
): value is "alert" {
  return value === "alert";
}

export function isNormalNotification(
  value: unknown,
): value is "normal" {
  return value === "normal";
}

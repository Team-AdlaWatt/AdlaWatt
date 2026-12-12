import {
  isAlertNotification,
  isNotificationType,
  isNormalNotification,
  NOTIFICATION_TYPES,
  type NotificationType,
} from "@/types/notifications";

describe("notification type contract", () => {
  it("recognizes Normal and Alert only", () => {
    expect(NOTIFICATION_TYPES).toEqual([
      "normal",
      "alert",
    ]);

    expect(isNotificationType("normal")).toBe(true);
    expect(isNotificationType("alert")).toBe(true);
    expect(isNotificationType("Normal")).toBe(false);
    expect(isNotificationType("warning")).toBe(false);
    expect(isNotificationType(null)).toBe(false);
    expect(isNotificationType(undefined)).toBe(false);
  });

  it("keeps Normal and Alert as distinct types", () => {
    const normal: NotificationType = "normal";
    const alert: NotificationType = "alert";

    expect(isNormalNotification(normal)).toBe(true);
    expect(isNormalNotification(alert)).toBe(false);
    expect(isAlertNotification(alert)).toBe(true);
    expect(isAlertNotification(normal)).toBe(false);
  });
});

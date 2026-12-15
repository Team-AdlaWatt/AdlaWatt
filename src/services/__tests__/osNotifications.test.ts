// OS notification mirror tests.
//
// presentOsNotification is fire-and-forget from the caller's
// side: the in-app row is already stored, so every skip and
// every native failure must resolve false instead of throwing.
// These lock the gates (web, Reminders switch, permission),
// the channel choice per type, and the tap deep-link route.

import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { Routes } from "@/constants/routes";
import {
  NOTICE_CHANNEL_ID,
  presentOsNotification,
} from "@/services/osNotifications";
import { ALERT_CHANNEL_ID } from "@/services/pushNotifications";
import { loadRemindersSetting } from "@/services/settings";

jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(
    async () => undefined,
  ),
  scheduleNotificationAsync: jest.fn(),
}));

jest.mock("@/services/settings", () => ({
  loadRemindersSetting: jest.fn(),
}));

// pushNotifications reads the EAS project id from here at
// module scope (getEasProjectId); give it the same shape the
// real config provides.
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        eas: {
          projectId: "test-project-id",
        },
      },
    },
    easConfig: {
      projectId: "test-project-id",
    },
  },
}));

const notifications =
  Notifications as unknown as {
    getPermissionsAsync: jest.Mock;
    setNotificationChannelAsync: jest.Mock;
    scheduleNotificationAsync: jest.Mock;
  };

const remindersSetting =
  loadRemindersSetting as jest.Mock;

const alert = {
  title: "Battery voltage too low",
  description: "Battery voltage is 11.4V.",
  type: "alert" as const,
};

const normal = {
  title: "Device Online",
  description: "AdlaWatt is connected.",
  type: "normal" as const,
};

describe("presentOsNotification", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    Platform.OS = "android";

    remindersSetting.mockResolvedValue(true);
    notifications.getPermissionsAsync.mockResolvedValue({
      status: "granted",
    });
    notifications.setNotificationChannelAsync.mockResolvedValue(
      undefined,
    );
    notifications.scheduleNotificationAsync.mockResolvedValue(
      "notification-id-1",
    );

    jest
      .spyOn(console, "debug")
      .mockImplementation(() => {});
    jest
      .spyOn(console, "warn")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("alerts present immediately on the alerts channel with the notifications route", async () => {
    await expect(
      presentOsNotification(alert),
    ).resolves.toBe(true);

    expect(
      notifications.scheduleNotificationAsync,
    ).toHaveBeenCalledWith({
      content: {
        title: alert.title,
        body: alert.description,
        sound: "default",
        data: {
          route: Routes.NOTIFICATIONS,
        },
      },
      trigger: { channelId: ALERT_CHANNEL_ID },
    });
  });

  test("normal notices present on the notices channel", async () => {
    await expect(
      presentOsNotification(normal),
    ).resolves.toBe(true);

    expect(
      notifications.scheduleNotificationAsync,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: { channelId: NOTICE_CHANNEL_ID },
      }),
    );
  });

  test("a disabled Reminders switch skips the OS pop-up", async () => {
    remindersSetting.mockResolvedValue(false);

    await expect(
      presentOsNotification(alert),
    ).resolves.toBe(false);

    expect(
      notifications.scheduleNotificationAsync,
    ).not.toHaveBeenCalled();
  });

  test("a refused permission skips without scheduling", async () => {
    notifications.getPermissionsAsync.mockResolvedValue({
      status: "denied",
    });

    await expect(
      presentOsNotification(alert),
    ).resolves.toBe(false);

    expect(
      notifications.scheduleNotificationAsync,
    ).not.toHaveBeenCalled();
  });

  test("web is a no-op and never touches the native module", async () => {
    Platform.OS = "web";

    await expect(
      presentOsNotification(alert),
    ).resolves.toBe(false);

    expect(
      notifications.getPermissionsAsync,
    ).not.toHaveBeenCalled();
    expect(
      notifications.scheduleNotificationAsync,
    ).not.toHaveBeenCalled();
  });

  test("a native scheduling failure resolves false instead of throwing", async () => {
    notifications.scheduleNotificationAsync.mockRejectedValue(
      new Error("no play services"),
    );

    await expect(
      presentOsNotification(alert),
    ).resolves.toBe(false);
  });
});

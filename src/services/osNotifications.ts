import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { Routes } from "@/constants/routes";
import {
  ALERT_CHANNEL_ID,
  ensureAlertChannel,
} from "@/services/pushNotifications";
import { loadRemindersSetting } from "@/services/settings";
import type { NotificationType } from "@/types/notifications";

// ============================================================
// OS NOTIFICATION MIRROR
// ============================================================
//
// In-app notifications are born in notificationService.ts
// (rows in the notifications table). This module is the other
// half of that: it hands the same title/description to the OS
// so the phone also pops a banner, shows it in the tray, and
// keeps it after the app is backgrounded.
//
// Reach: the rules that create notifications run in the app
// (Realtime subscribers), so this fires while the app is
// running — foreground, or backgrounded as long as the JS
// runtime is alive. A force-closed app has nothing to mirror;
// delivery there needs server-side rules and a push sender.
//
// Gating (no new preference): the existing device-level
// Reminders switch in Alerts settings. OFF means the user
// asked for no phone pop-ups, so every mirror stops there.
//
// Nothing here throws. A refused permission, a device without
// Play services, or a channel setup hiccup only warns, so a
// notification can never fail because its pop-up did.
// ============================================================

// Server alerts keep their own channel so they stay
// distinguishable from local reminders (and can be silenced
// separately in system settings). Ordinary notices get the
// sibling channel below.
export const NOTICE_CHANNEL_ID =
  "adlawatt-notices";

export interface OsNotificationInput {
  title: string;
  description: string;
  type: NotificationType;
}

// Created once per launch. Android channels are idempotent
// (same id = same channel), so this stays cheap and safe
// across StrictMode remounts and OTA reloads.
let channelsReady: Promise<void> | null =
  null;

const ensureNoticeChannel =
  async (): Promise<void> => {
    if (Platform.OS !== "android") {
      return;
    }

    try {
      await Notifications.setNotificationChannelAsync(
        NOTICE_CHANNEL_ID,
        {
          name: "AdlaWatt Notifications",
          // HIGH is what makes Android drop the banner down
          // (and play the sound) instead of silently
          // filing the entry in the shade.
          importance:
            AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 400],
          sound: "default",
          enableVibrate: true,
          showBadge: true,
        },
      );
    } catch (error) {
      console.warn(
        "Notice channel setup failed:",
        error instanceof Error
          ? error.message
          : error,
      );
    }
  };

const ensureChannels = (): Promise<void> => {
  if (Platform.OS !== "android") {
    return Promise.resolve();
  }

  if (!channelsReady) {
    channelsReady = (async () => {
      await ensureAlertChannel();
      await ensureNoticeChannel();
    })().catch(() => {
      // Both helpers swallow their own failures; this only
      // guards the composition. Reset so a later call can
      // retry instead of caching a rejected promise.
      channelsReady = null;
    });
  }

  return channelsReady;
};

/**
 * Presents an already-stored in-app notification as an OS
 * notification on this device.
 *
 * Resolves true when the OS accepted the notification, false
 * when it was skipped (web, Reminders switch OFF, permission
 * refused) or failed. Callers should fire-and-forget: the
 * in-app row is the source of truth and is already written.
 */
export const presentOsNotification = async (
  input: OsNotificationInput,
): Promise<boolean> => {
  if (Platform.OS === "web") {
    return false;
  }

  try {
    // Menu > Alerts > Reminders. Read per notification rather
    // than cached so flipping the switch takes effect on the
    // very next one.
    if (!(await loadRemindersSetting())) {
      console.debug(
        `[os-notifications] skipped "${input.title}" (reminders off).`,
      );

      return false;
    }

    const permissions =
      await Notifications.getPermissionsAsync();

    if (permissions.status !== "granted") {
      console.debug(
        `[os-notifications] skipped "${input.title}" (permission ${permissions.status}).`,
      );

      return false;
    }

    await ensureChannels();

    const channelId =
      input.type === "alert"
        ? ALERT_CHANNEL_ID
        : NOTICE_CHANNEL_ID;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.description,
        sound: "default",
        // The reminder tap listener already deep-links by
        // content.data.route, so tapping an alert lands on the
        // notification list without a second listener.
        data: {
          route: Routes.NOTIFICATIONS,
        },
      },
      // Android attaches the channel through the trigger; on
      // iOS there are no channels, so null = present now.
      trigger:
        Platform.OS === "android"
          ? { channelId }
          : null,
    });

    return true;
  } catch (error) {
    console.warn(
      `OS notification failed for "${input.title}":`,
      error instanceof Error
        ? error.message
        : error,
    );

    return false;
  }
};

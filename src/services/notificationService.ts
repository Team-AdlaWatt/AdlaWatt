import {
  getAuthenticatedUserSafe,
  supabase,
} from "@/lib/supabase";

import {
  getMonitoringData,
  getMonitoringDataResult,
} from "@/services/monitoringService";
import {
  isBatteryCharging,
  isBatteryDischarging,
  isBatteryReadingError,
  isMonitoringRow,
  normalizeMonitoringRow,
  type MonitoringData,
} from "@/services/monitoringSchema";
import {
  isDbReadingFresh,
  isDeviceOnline,
} from "@/utils/monitoringDisplay";
import {
  type BatteryStateInput,
} from "@/services/recommendation";
import { applySocTableToBatteryState } from "@/services/socTable";
import {
  evaluateSelection,
  type SelectionElectronics,
} from "@/services/recommendationSelection";
import {
  subscribeResilientChannel,
  type ResilientSubscription,
} from "@/services/realtimeResubscribe";
import { sendAlertEmail } from "@/services/alertEmailService";
import { presentOsNotification } from "@/services/osNotifications";
import {
  type NotificationType,
} from "@/types/notifications";

export type { NotificationType };

// ============================================================
// TYPES
// ============================================================

export interface NotificationData {
  notif_id: string;
  user_id: string;
  title: string;
  description: string;
  type: NotificationType;
  read: boolean;
  created_at: string;
}

export interface NotificationRule {
  title: string;
  description: string;
  type: NotificationType;
  /** Stable per-event key; prevents one component suppressing another. */
  dedupeKey?: string;
}

// ============================================================
// CONFIGURATION
// ============================================================
//
// These values are intentionally kept here so the notification
// rules can be adjusted without changing the monitoring table.
//
// The monitoring table itself does not define safe-load or
// safe-voltage thresholds, so those values are configurable
// rather than assumed to be database constraints.
// ============================================================

const NOTIFICATION_COOLDOWN_MS =
  10 * 60 * 1000;

const UPDATE_NOTIFICATION_COOLDOWN_MS =
  5 * 60 * 1000;

const SOLAR_INPUT_MILESTONE_WATTS =
  50;

const CURRENT_LOAD_MILESTONE_WATTS =
  50;

// Freshness tripwire for last_seen. This only controls the
// "Monitoring Data Stale" alert cadence; the dashboard's
// online/offline gate follows device_status.
// The ESP32 heartbeats every 5s, so 60s avoids alert spam
// while still catching a genuinely silent unit within a minute.
// (Server-side, the heartbeat cron owns the Offline
// device_status flip on its own cadence.)
const STALE_MONITORING_INTERVAL_MS =
  60 * 1000;

// ------------------------------------------------------------
// FIXED SAFETY THRESHOLDS
// ------------------------------------------------------------
//
// Frozen engineering values (from the former admin defaults:
// 11.6 V / 14.6 V window, 480 W high-load trip). The admin
// dashboard is a non-functional shell — nobody publishes
// thresholds at runtime — so the rules consume these
// constants directly. To retune, change the literals below
// (and the matching tests); the rule functions themselves
// take injected values and stay unit-testable.
//
//   HIGH_LOAD_WATTS     → checkHighCurrentLoad
//     ("High Current Load", alert)
//   BATTERY_VOLTAGE_MIN → checkBatteryVoltageTooLow
//     ("Battery Voltage Too Low", alert)
//   BATTERY_VOLTAGE_MAX → checkBatteryVoltageTooHigh
//     ("Battery Voltage Too High", alert)
//
// Temperature editor rows never had consumer rules (temp
// alerts come from ESP32 status transitions).
//
// See implementation plan/notification_catalog.md.
// ------------------------------------------------------------

export const HIGH_LOAD_WATTS = 480;

export const BATTERY_VOLTAGE_MIN = 11.6;

export const BATTERY_VOLTAGE_MAX = 14.6;


// ============================================================
// NULL-SAFE RULE VIEW
// ============================================================
//
// The dashboard keeps nulls so it can render "Sensor fault" /
// "--". Notification comparisons need defined values, so every
// nullable field is filled from the previous reading when
// available, then from a conservative default. This keeps a
// missing reading from firing false low-battery/zero alerts.

type Defined<T> = Exclude<T, null | undefined>;

export type MonitoringRuleData = {
  [K in keyof MonitoringData]: Defined<MonitoringData[K]>;
};

const DEFAULT_RULE_DATA: MonitoringRuleData = {
  battery_level: 100,
  battery_status: "Idle",
  time_remaining: "0h 00m",
  voltage: 12.6,
  watt_hours: 0,
  current_load: 0,
  device_status: "Offline",

  solar_input: 0,
  solar_status: "Low",
  solar_timer: "00:00:00",
  solar_voltage: 0,
  solar_current: 0,
  total_energy: 0,
  cumulative_energy_input_wh: 0,

  dod_status: "Safe",

  solar_temperature: 25,
  solar_temperature_status: "Nominal",

  interior_temp: 25,
  interior_temp_status: "Nominal",

  ac_voltage: 0,
  ac_current: 0,

  last_seen: "",
  heartbeat_expires_at: "",
};

const toMonitoringRuleData = (
  data: MonitoringData,
  fallback?: MonitoringRuleData | null,
): MonitoringRuleData => ({
  battery_level:
    data.battery_level ??
    fallback?.battery_level ??
    DEFAULT_RULE_DATA.battery_level,
  battery_status:
    data.battery_status ??
    fallback?.battery_status ??
    DEFAULT_RULE_DATA.battery_status,
  time_remaining:
    data.time_remaining ??
    fallback?.time_remaining ??
    DEFAULT_RULE_DATA.time_remaining,
  voltage:
    data.voltage ??
    fallback?.voltage ??
    DEFAULT_RULE_DATA.voltage,
  watt_hours:
    data.watt_hours ??
    fallback?.watt_hours ??
    DEFAULT_RULE_DATA.watt_hours,
  current_load:
    data.current_load ??
    fallback?.current_load ??
    DEFAULT_RULE_DATA.current_load,
  device_status:
    data.device_status ??
    fallback?.device_status ??
    DEFAULT_RULE_DATA.device_status,

  solar_input:
    data.solar_input ??
    fallback?.solar_input ??
    DEFAULT_RULE_DATA.solar_input,
  solar_status:
    data.solar_status ??
    fallback?.solar_status ??
    DEFAULT_RULE_DATA.solar_status,
  solar_timer:
    data.solar_timer ??
    fallback?.solar_timer ??
    DEFAULT_RULE_DATA.solar_timer,
  solar_voltage:
    data.solar_voltage ??
    fallback?.solar_voltage ??
    DEFAULT_RULE_DATA.solar_voltage,
  solar_current:
    data.solar_current ??
    fallback?.solar_current ??
    DEFAULT_RULE_DATA.solar_current,
  total_energy:
    data.total_energy ??
    fallback?.total_energy ??
    DEFAULT_RULE_DATA.total_energy,
  cumulative_energy_input_wh:
    data.cumulative_energy_input_wh ??
    fallback?.cumulative_energy_input_wh ??
    DEFAULT_RULE_DATA.cumulative_energy_input_wh,

  dod_status:
    data.dod_status ??
    fallback?.dod_status ??
    DEFAULT_RULE_DATA.dod_status,

  solar_temperature:
    data.solar_temperature ??
    fallback?.solar_temperature ??
    DEFAULT_RULE_DATA.solar_temperature,
  solar_temperature_status:
    data.solar_temperature_status ??
    fallback?.solar_temperature_status ??
    DEFAULT_RULE_DATA.solar_temperature_status,

  interior_temp:
    data.interior_temp ??
    fallback?.interior_temp ??
    DEFAULT_RULE_DATA.interior_temp,
  interior_temp_status:
    data.interior_temp_status ??
    fallback?.interior_temp_status ??
    DEFAULT_RULE_DATA.interior_temp_status,

  ac_voltage:
    data.ac_voltage ??
    fallback?.ac_voltage ??
    DEFAULT_RULE_DATA.ac_voltage,
  ac_current:
    data.ac_current ??
    fallback?.ac_current ??
    DEFAULT_RULE_DATA.ac_current,

  last_seen:
    data.last_seen ??
    fallback?.last_seen ??
    DEFAULT_RULE_DATA.last_seen,

  heartbeat_expires_at:
    data.heartbeat_expires_at ??
    fallback?.heartbeat_expires_at ??
    DEFAULT_RULE_DATA.heartbeat_expires_at,
});


// ============================================================
// INTERNAL STATE
// ============================================================

let previousMonitoring:
  MonitoringRuleData | null = null;

let currentUserId:
  string | null = null;

let monitoringChannel:
  | ReturnType<typeof supabase.channel>
  | null = null;

let componentsChannel:
  | ReturnType<typeof supabase.channel>
  | null = null;

let monitoringSubscription:
  ResilientSubscription | null = null;

let componentsSubscription:
  ResilientSubscription | null = null;

let staleMonitoringTimer:
  | ReturnType<typeof setInterval>
  | null = null;

let authSubscription:
  | ReturnType<
      typeof supabase.auth.onAuthStateChange
    >["data"]["subscription"]
  | null = null;

let notificationServiceStarted =
  false;

let notificationProcessing =
  false;

type PendingMonitoringEvent =
  | {
      kind: "updated";
      userId: string;
      data: MonitoringData;
    }
  | {
      kind: "missing";
      userId: string;
    };

// Realtime can outpace slow notification inserts. Keep every
// event in receipt order instead of dropping transitions while
// another event is being evaluated.
let pendingMonitoringEvents:
  PendingMonitoringEvent[] = [];

const notificationCooldowns =
  new Map<string, number>();

const milestoneState = {
  solarInputMilestone: 0,
  currentLoadMilestone: 0,
  runtimeHourBucket: null as number | null,
  runtimeLastValue: null as string | null,
};


// ============================================================
// HELPER: CURRENT USER
// ============================================================

const getAuthenticatedUser =
  async () => {
    // Safe helper: returns null silently when logged out,
    // on fresh install, or before session restore — avoids
    // "Auth session missing!" console.error noise on login.
    return getAuthenticatedUserSafe();
  };

// Logout guard: stale timers / Realtime callbacks capture a
// userId string that outlives the session. After signOut the
// JWT is gone, so any notifications insert would 401 / violate
// RLS (user_id = auth.uid()). Skip those writes silently.
// Local getSession only — no network, safe during teardown.
const isStaleLogoutWrite =
  async (
    userId: string,
  ): Promise<boolean> => {
    if (
      !currentUserId ||
      currentUserId !== userId
    ) {
      return true;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        return true;
      }
    } catch {
      return true;
    }

    return false;
  };


// ============================================================
// FETCH CURRENT MONITORING DATA
// ============================================================
//
// This follows the exact identity pattern used by
// monitoringService.ts:
//
// Supabase Auth user.id
//        ↓
// monitoring.user_id
//        ↓
// user's monitoring row
// ============================================================

// ============================================================
// FETCH CURRENT MONITORING DATA
// ============================================================
//
// Notification rules need the same full row the dashboard
// uses, including last_seen. Delegate to the monitoring
// service so the select list, column guard, and
// normalization can never drift apart from the dashboard.
// ============================================================

const getCurrentMonitoringNotificationData =
  async (
    forceFresh = false,
  ): Promise<MonitoringData | null> => {

    return getMonitoringData(
      forceFresh
        ? {
            forceRefresh: true,
            bypassCache: true,
          }
        : {},
    );
  };


// ============================================================
// COOLDOWN MATH (pure, exported for unit tests)
// ============================================================
//
// True when a previous firing at lastMs still suppresses a new
// one at nowMs. Undefined lastMs (never fired) never suppresses.
//
// Both create paths below delegate their in-memory and DB
// last-created checks to this helper so the rule is defined
// once and tested directly.
// ============================================================

export const isWithinCooldown = (
  lastMs: number | undefined,
  nowMs: number,
  windowMs: number,
): boolean => {
  if (lastMs === undefined) {
    return false;
  }

  if (
    !Number.isFinite(lastMs) ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(windowMs) ||
    windowMs <= 0
  ) {
    return false;
  }

  return nowMs - lastMs < windowMs;
};

// ============================================================
// CREATE NOTIFICATION
// ============================================================
//
// Notifications are always assigned to the authenticated
// user's ID.
//
// This maintains:
//
// auth user.id
//      ↓
// notifications.user_id
//
// RLS also requires user_id = auth.uid().
// ============================================================

const createNotification = async (
  userId: string,
  rule: NotificationRule,
): Promise<boolean> => {

  if (
    await isStaleLogoutWrite(userId)
  ) {
    console.debug(
      `[notifications] skipped "${rule.title}" (signed out).`,
    );

    return false;
  }

  const now = Date.now();

  const cooldownKey =
    `${userId}:${rule.type}:${rule.title}${
      rule.dedupeKey ? `:${rule.dedupeKey}` : ""
    }`;

  const previousNotificationTime =
    notificationCooldowns.get(
      cooldownKey,
    );

  if (
    isWithinCooldown(
      previousNotificationTime,
      now,
      NOTIFICATION_COOLDOWN_MS,
    )
  ) {
    return false;
  }

  let existingNotificationQuery = supabase
    .from("notifications")
    .select(
      "notif_id, created_at",
    )
    .eq(
      "user_id",
      userId,
    )
    .eq(
      "title",
      rule.title,
    )
    .eq(
      "type",
      rule.type,
    );

  if (rule.dedupeKey) {
    existingNotificationQuery =
      existingNotificationQuery.eq(
        "description",
        rule.description,
      );
  }

  const {
    data: existingNotification,
    error: existingError,
  } = await existingNotificationQuery
    .order(
      "created_at",
      {
        ascending: false,
      },
    )
    .limit(1)
    .maybeSingle();

  if (existingError) {
    // Logout race (401 / RLS after signOut) is expected —
    // downgrade to debug when the session is gone.
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        console.debug(
          "Skipped notification cooldown check (signed out).",
        );

        return false;
      }
    } catch {
      return false;
    }

    console.error(
      "Error checking previous notification:",
      existingError.message,
    );

    return false;
  }

  if (existingNotification) {

    const lastCreatedAt =
      new Date(
        existingNotification.created_at,
      ).getTime();

    if (
      isWithinCooldown(
        Number.isNaN(lastCreatedAt)
          ? undefined
          : lastCreatedAt,
        now,
        NOTIFICATION_COOLDOWN_MS,
      )
    ) {

      notificationCooldowns.set(
        cooldownKey,
        lastCreatedAt,
      );

      return false;
    }
  }

  const {
    error: insertError,
  } = await supabase
    .from("notifications")
    .insert({
      user_id: userId,
      title: rule.title,
      description: rule.description,
      type: rule.type,
      read: false,
    });

  if (insertError) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        console.debug(
          `[notifications] skipped "${rule.title}" insert (signed out).`,
        );

        return false;
      }
    } catch {
      return false;
    }

    console.error(
      `Error creating notification "${rule.title}":`,
      insertError.message,
    );

    return false;
  }

  notificationCooldowns.set(
    cooldownKey,
    now,
  );

  console.log(
    `Notification created: ${rule.title}`,
  );
  maybeSendAlertEmail(userId, rule);
  void presentOsNotification(rule);

  return true;
};


// ============================================================
// ALERT EMAIL (fire-and-forget, AgentMail Edge Function)
// ============================================================
//
// Sends alert notifications through the deployed
// send-alert-email function after the in-app row is stored.
// Never blocks or throws — failures only warn. Insert
// cooldowns already rate-limit sends.
// ============================================================

const maybeSendAlertEmail = (
  userId: string,
  rule: NotificationRule,
): void => {
  if (rule.type !== "alert") {
    return;
  }

  void getAuthenticatedUser()
    .then(async (user) => {
      if (
        !user ||
        user.id !== userId ||
        !user.email
      ) {
        return;
      }

      // Global per-user email switch (preferences modal,
      // default ON). OFF skips the send silently — in-app
      // rows above are unaffected. Fail-open on read errors
      // so a lookup hiccup never swallows a safety alert.
      try {
        const { data: prefs } = await supabase
          .from("users")
          .select("email_notifications")
          .eq("id", userId)
          .maybeSingle();

        if (
          prefs &&
          (prefs as { email_notifications?: boolean | null })
            .email_notifications === false
        ) {
          console.debug(
            `[alert-email] skipped for "${rule.title}" (email notifications off).`,
          );

          return;
        }
      } catch {
        // Fail-open: fall through to send.
      }

      return sendAlertEmail({
        subject: `AdlaWatt Alert: ${rule.title}`,
        title: rule.title,
        description: rule.description,
        type: "alert",
        to: user.email,
        timestamp: new Date().toLocaleString(),
      }).then((result) => {
        if (result.success) {
          console.log(
            `[alert-email] sent to ${result.recipient} for "${rule.title}"`,
          );
        } else {
          console.warn(
            `Alert email not sent for "${rule.title}":`,
            result.error,
          );
        }
      });
    })
    .catch((error) => {
      console.warn(
        "Alert email lookup failed:",
        error instanceof Error
          ? error.message
          : error,
      );
    });
};


// ============================================================
// CREATE NOTIFICATION WITHOUT COOLDOWN
// ============================================================
//
// Used only where the service needs a special transition
// behavior and the normal cooldown mechanism should not
// interfere.
// ============================================================

const createNotificationWithCooldown =
  async (
    userId: string,
    rule: NotificationRule,
    cooldownMs: number,
  ): Promise<boolean> => {

    if (
      await isStaleLogoutWrite(userId)
    ) {
      console.debug(
        `[notifications] skipped "${rule.title}" (signed out).`,
      );

      return false;
    }

    const now = Date.now();

    const cooldownKey =
      `${userId}:${rule.type}:${rule.title}`;

    const previousNotificationTime =
      notificationCooldowns.get(
        cooldownKey,
      );

    if (
      isWithinCooldown(
        previousNotificationTime,
        now,
        cooldownMs,
      )
    ) {
      return false;
    }

    const {
      data: existingNotification,
      error: existingError,
    } = await supabase
      .from("notifications")
      .select(
        "notif_id, created_at",
      )
      .eq(
        "user_id",
        userId,
      )
      .eq(
        "title",
        rule.title,
      )
      .eq(
        "type",
        rule.type,
      )
      .order(
        "created_at",
        {
          ascending: false,
        },
      )
      .limit(1)
      .maybeSingle();

    if (existingError) {
      console.error(
        "Error checking notification cooldown:",
        existingError.message,
      );

      return false;
    }

    if (existingNotification) {

      const lastCreatedAt =
        new Date(
          existingNotification.created_at,
        ).getTime();

      if (
        isWithinCooldown(
          Number.isNaN(lastCreatedAt)
            ? undefined
            : lastCreatedAt,
          now,
          cooldownMs,
        )
      ) {

        notificationCooldowns.set(
          cooldownKey,
          lastCreatedAt,
        );

        return false;
      }
    }

    const {
      error: insertError,
    } = await supabase
      .from("notifications")
      .insert({
        user_id: userId,
        title: rule.title,
        description: rule.description,
        type: rule.type,
        read: false,
      });

    if (insertError) {
      console.error(
        `Error creating notification "${rule.title}":`,
        insertError.message,
      );

      return false;
    }

    notificationCooldowns.set(
      cooldownKey,
      now,
    );

    console.log(
      `Notification created: ${rule.title}`,
    );

    maybeSendAlertEmail(userId, rule);
    void presentOsNotification(rule);

    return true;
  };


// ============================================================
// NORMAL NOTIFICATION RULES
// ============================================================

// ------------------------------------------------------------
// DEVICE ONLINE
// ------------------------------------------------------------

const checkDeviceOnline = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (
    current.device_status ===
      "Online" &&
    previous?.device_status !==
      "Online"
  ) {

    await createNotification(
      userId,
      {
        title: "Device Online",
        description:
          "AdlaWatt is connected and actively sending monitoring data.",
        type: "normal",
      },
    );

    // Report components already inactive when device becomes online.
    await reportInactiveComponentsOnline(userId);
  }
};


// ------------------------------------------------------------
// DEVICE OFFLINE
// ------------------------------------------------------------
//
// This normal notification represents an explicit transition
// from Online to Offline.
//
// A separate alert is generated when the monitoring data is
// stale or last_seen is missing.
// ------------------------------------------------------------

const checkDeviceOffline = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (
    current.device_status ===
      "Offline" &&
    previous?.device_status ===
      "Online"
  ) {

    await createNotification(
      userId,
      {
        title: "Device Offline",
        description:
          "AdlaWatt is currently disconnected from the monitoring system.",
        type: "normal",
      },
    );
  }
};


// ------------------------------------------------------------
// BATTERY CHARGING
// ------------------------------------------------------------

const checkBatteryCharging = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (
    isBatteryCharging(
      current.battery_status,
    ) &&
    !isBatteryCharging(
      previous?.battery_status,
    )
  ) {

    await createNotification(
      userId,
      {
        title: "Battery Charging",
        description:
          "The battery is currently charging.",
        type: "normal",
      },
    );
  }
};


// ------------------------------------------------------------
// BATTERY DISCHARGING
// ------------------------------------------------------------

const checkBatteryDischarging = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (
    current.battery_status ===
      "Discharging" &&
    previous?.battery_status !==
      "Discharging"
  ) {

    await createNotification(
      userId,
      {
        title: "Battery Discharging",
        description:
          "The battery is currently supplying power to connected devices.",
        type: "normal",
      },
    );
  }
};


// ------------------------------------------------------------
// BATTERY IDLE
// ------------------------------------------------------------

const checkBatteryIdle = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (
    current.battery_status ===
      "Idle" &&
    previous?.battery_status !==
      "Idle"
  ) {

    await createNotification(
      userId,
      {
        title: "Battery Idle",
        description:
          "The battery is currently neither charging nor discharging.",
        type: "normal",
      },
    );
  }
};


// ------------------------------------------------------------
// BATTERY FULLY CHARGED
// ------------------------------------------------------------
//
// 100% is NORMAL.
//
// It fires when the battery reaches 100% from a lower level.
// ------------------------------------------------------------

const checkBatteryFullyCharged =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.battery_level ===
        100 &&
      previous !== null &&
      previous.battery_level <
        100
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Fully Charged",
          description:
            "Battery level has reached 100% and is fully charged.",
          type: "normal",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY LEVEL UPDATED
// ------------------------------------------------------------
//
// This is intentionally cooldown-protected because the ESP32
// can update the battery level repeatedly.
// ------------------------------------------------------------

const checkBatteryLevelUpdated =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      current.battery_level !==
        previous.battery_level
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Battery Level Updated",
          description:
            `The battery level has been updated with the latest percentage value from ${current.battery_level}%.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// SOLAR TEMPERATURE STATUS
// ------------------------------------------------------------

const checkSolarTemperatureStatus =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (previous === null) {
      return;
    }

    const solarTemperatureCritical =
      current.solar_temperature_status.startsWith(
        "Critical",
      );

    const previousSolarTemperatureCritical =
      previous.solar_temperature_status.startsWith(
        "Critical",
      );

    if (
      current.solar_temperature_status ===
        "Nominal" &&
      previous.solar_temperature_status !==
        "Nominal"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Temperature Nominal",
          description:
            "The solar temperature status is Nominal.",
          type: "normal",
        },
      );
    }

    if (
      current.solar_temperature_status ===
        "Elevated" &&
      previous.solar_temperature_status !==
        "Elevated"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Temperature Elevated",
          description:
            "Solar panel temperature is above its normal range but is not critical.",
          type: "normal",
        },
      );
    }

    if (
      current.solar_temperature_status ===
        "High" &&
      previous.solar_temperature_status !==
        "High"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Temperature High",
          description:
            "Solar panel temperature is high but has not reached the critical level.",
          type: "normal",
        },
      );
    }

    if (
      solarTemperatureCritical &&
      !previousSolarTemperatureCritical
    ) {

      await createNotification(
        userId,
        {
          title:
            "Critical Solar Temperature",
          description:
            "Solar panel temperature has reached a critical level. Monitor the system and check it when safe.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// SOLAR STATUS (Low / Moderate / High)
// ------------------------------------------------------------

const checkSolarStatus = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
) => {

  if (previous === null) {
    return;
  }

  if (
    current.solar_status !==
    previous.solar_status
  ) {

    if (
      current.solar_status ===
        "Low"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Input Low",
          description:
            "Solar input is currently at a low level.",
          type: "normal",
        },
      );

      return;
    }

    if (
      current.solar_status ===
        "Moderate"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Input Moderate",
          description:
            "Solar input is at a moderate level.",
          type: "normal",
        },
      );

      return;
    }

    await createNotification(
      userId,
      {
        title:
          "Solar Input High",
        description:
          "Solar input is high and the system is receiving strong solar energy.",
        type: "normal",
      },
    );
  }
};


// ------------------------------------------------------------
// SOLAR INPUT DETECTED / NO SOLAR INPUT
// ------------------------------------------------------------

const checkSolarInputState =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (previous === null) {
      return;
    }

    if (
      previous.solar_input <= 0 &&
      current.solar_input > 0
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Input Detected",
          description:
            "The solar_input value is greater than zero.",
          type: "normal",
        },
      );
    }

    if (
      previous.solar_input > 0 &&
      current.solar_input === 0
    ) {

      await createNotification(
        userId,
        {
          title:
            "No Solar Input",
          description:
            "The solar_input value is zero.",
          type: "normal",
        },
      );
    }
  };


// ------------------------------------------------------------
// SOLAR CHARGING ACTIVITY (50 W milestones)
// ------------------------------------------------------------
//
// Example:
//
// 0 W → 50 W → Notification
// 50 W → 100 W → Notification
//
// If the solar input decreases, the baseline follows the
// new lower level without notifying, so the next upward
// 50 W crossing notifies from there.
// ------------------------------------------------------------

const checkSolarInputMilestone =
  async (
    userId: string,
    current: MonitoringRuleData,
  ) => {

    const currentMilestone =
      Math.floor(
        current.solar_input /
          SOLAR_INPUT_MILESTONE_WATTS,
      ) *
      SOLAR_INPUT_MILESTONE_WATTS;

    if (
      currentMilestone <= 0
    ) {

      milestoneState.solarInputMilestone =
        0;

      return;
    }

    if (
      currentMilestone <
      milestoneState.solarInputMilestone
    ) {

      milestoneState.solarInputMilestone =
        currentMilestone;

      return;
    }

    if (
      currentMilestone >
      milestoneState.solarInputMilestone
    ) {

      milestoneState.solarInputMilestone =
        currentMilestone;

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Solar Charging Activity",
          description:
            `Solar energy input has reached another 50 W interval. Current solar input: ${current.solar_input} W.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// CURRENT LOAD DETECTED / NO CURRENT LOAD
// ------------------------------------------------------------

const checkCurrentLoadState =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (previous === null) {
      return;
    }

    if (
      previous.current_load <= 0 &&
      current.current_load > 0
    ) {

      await createNotification(
        userId,
        {
          title:
            "Current Load Detected",
          description:
            "The current_load value is greater than zero.",
          type: "normal",
        },
      );
    }

    if (
      previous.current_load > 0 &&
      current.current_load === 0
    ) {

      await createNotification(
        userId,
        {
          title:
            "No Current Load",
          description:
            "The current_load value is zero.",
          type: "normal",
        },
      );
    }
  };


// ------------------------------------------------------------
// LOAD ACTIVITY (50 W milestones)
// ------------------------------------------------------------
//
// Every additional 50 W of power consumption notifies.
// If the load decreases, the baseline follows the new
// lower level without notifying.
// ------------------------------------------------------------

const checkCurrentLoadMilestone =
  async (
    userId: string,
    current: MonitoringRuleData,
  ) => {

    const currentMilestone =
      Math.floor(
        current.current_load /
          CURRENT_LOAD_MILESTONE_WATTS,
      ) *
      CURRENT_LOAD_MILESTONE_WATTS;

    if (
      currentMilestone <= 0
    ) {

      milestoneState.currentLoadMilestone =
        0;

      return;
    }

    if (
      currentMilestone <
      milestoneState.currentLoadMilestone
    ) {

      milestoneState.currentLoadMilestone =
        currentMilestone;

      return;
    }

    if (
      currentMilestone >
      milestoneState.currentLoadMilestone
    ) {

      milestoneState.currentLoadMilestone =
        currentMilestone;

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Load Activity Detected",
          description:
            `Power consumption has reached another 50 W interval. Current load: ${current.current_load} W.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// BATTERY VOLTAGE UPDATED
// ------------------------------------------------------------

const checkBatteryVoltageUpdated =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      current.voltage !==
        previous.voltage
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Battery Voltage Updated",
          description:
            `The battery voltage value has been updated to ${current.voltage} V.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// RUNTIME UPDATED (every 1 hour)
// ------------------------------------------------------------
//
// Example:
//
// 8h 45m → Notification (baseline)
// After 1 hour → 7h 45m → Notification
//
// Uses the latest time_remaining value. Invalid values
// are ignored here and handled by Invalid Time Remaining.
// ------------------------------------------------------------

const checkBatteryRuntimeUpdated =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    const parseHourBucket = (
      value: string,
    ): number | null => {

      if (
        typeof value !==
          "string"
      ) {
        return null;
      }

      const match =
        value
          .trim()
          .match(
            /^(\d+)h\s+\d{2}m$/,
          );

      if (!match) {
        return null;
      }

      return parseInt(
        match[1],
        10,
      );
    };

    const hourBucket =
      parseHourBucket(
        current.time_remaining,
      );

    if (
      hourBucket === null
    ) {
      return;
    }

    if (
      previous === null ||
      milestoneState.runtimeHourBucket ===
        null
    ) {

      milestoneState.runtimeHourBucket =
        hourBucket;

      milestoneState.runtimeLastValue =
        current.time_remaining;

      return;
    }

    if (
      current.time_remaining ===
        milestoneState.runtimeLastValue
    ) {
      return;
    }

    if (
      hourBucket !==
      milestoneState.runtimeHourBucket
    ) {

      milestoneState.runtimeHourBucket =
        hourBucket;

      milestoneState.runtimeLastValue =
        current.time_remaining;

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Runtime Updated",
          description:
            `Estimated remaining runtime is ${current.time_remaining}.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );

      return;
    }

    milestoneState.runtimeLastValue =
      current.time_remaining;
  };


// ------------------------------------------------------------
// WATT-HOURS UPDATED
// ------------------------------------------------------------

const checkWattHoursUpdated =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      current.watt_hours !==
        previous.watt_hours
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Watt-Hours Updated",
          description:
            `The watt_hours value has been updated to ${current.watt_hours} Wh.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// DEPTH OF DISCHARGE SAFE
// ------------------------------------------------------------

const checkDepthOfDischarge =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (previous === null) {
      return;
    }

    // dod_status is binary (Safe | Unsafe), so any arrival
    // at Safe comes from Unsafe: only the transition-accurate
    // title fires (the generic "Safe" title was a duplicate).
    if (
      current.dod_status ===
        "Safe" &&
      previous.dod_status ===
        "Unsafe"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Depth of Discharge Returned to Safe",
          description:
            "The dod_status value changed from Unsafe to Safe.",
          type: "normal",
        },
      );
    }

    if (
      current.dod_status ===
        "Unsafe" &&
      previous.dod_status !==
        "Unsafe"
    ) {

      await createNotification(
        userId,
        {
          title:
            "Unsafe Depth of Discharge",
          description:
            "Battery depth of discharge has reached an unsafe level. Recharge the battery immediately.",
          type: "alert",
        },
      );
    }
  };


const toSelectionBattery = (
  row: MonitoringRuleData,
): BatteryStateInput => {
  const battery = applySocTableToBatteryState({
    soc: row.battery_level,
    voltage: row.voltage,
    remainingWh: row.watt_hours,
    dod:
      row.dod_status === "Safe" ||
      row.dod_status === "Unsafe"
        ? row.dod_status
        : undefined,
  });

  return {
    ...battery,
    currentLoadW: row.current_load,
  };
};


const loadSelectionForRules = async (
  userId: string,
): Promise<SelectionElectronics[]> => {

  try {

    const { fetchSelectedElectronics } = await import(
      "@/services/electronicsService"
    );
    const resolved = await fetchSelectedElectronics();

    return resolved.map((item) => ({
      id: item.id,
      name: item.name,
      watts: `${item.watts}W`,
      area: item.area,
      imageKey:
        item.source === "catalog"
          ? item.id
          : null,
      imageUrl: item.imageUrl ?? null,
    }));

  } catch {

    const { data, error } = await supabase
      .from("electronics")
      .select(
        "app_id, electronics_name, watts, catalog_key",
      )
      .eq("user_id", userId)
      .eq("selection", true);

    if (error) {

      console.error(
        "Electronics selection rule check error:",
        error.message,
      );

      return [];
    }

    const rows = (data ?? []) as {
      app_id: string | null;
      electronics_name: string | null;
      watts: number | string | null;
      catalog_key: string | null;
    }[];

    return rows
      .map((row): SelectionElectronics | null => {
        const watts = Number(row.watts);

        if (!Number.isFinite(watts) || watts <= 0) {
          return null;
        }

        return {
          id: String(row.app_id),
          name: String(
            row.electronics_name ?? "Electronics",
          ),
          watts: `${watts}W`,
          imageKey: row.catalog_key ?? null,
        };
      })
      .filter(
        (item): item is SelectionElectronics =>
          item !== null,
      );
  }
};


// ------------------------------------------------------------
// ELECTRONICS BECAME ADVISABLE
// ------------------------------------------------------------
//
// Fires when the shared evaluator changes from a non-recommended
// verdict to "recommended" for the current selection. The rule
// and the UI verdicts use the same evaluator by construction.
// ------------------------------------------------------------

const checkElectronicsBecameAdvisable = async (
  userId: string,
  current: MonitoringRuleData,
  previous: MonitoringRuleData | null,
): Promise<void> => {

  if (
    previous === null ||
    !isDbReadingFresh(previous) ||
    !isDbReadingFresh(current)
  ) {
    return;
  }

  const selection = await loadSelectionForRules(userId);

  if (selection.length <= 0) {
    return;
  }

  const previousEvaluation = evaluateSelection(
    toSelectionBattery(previous),
    selection,
    {
      deviceOnline: isDeviceOnline(
        previous.device_status,
      ),
      readingFresh: true,
    },
  );
  const currentEvaluation = evaluateSelection(
    toSelectionBattery(current),
    selection,
    {
      deviceOnline: isDeviceOnline(
        current.device_status,
      ),
      readingFresh: true,
    },
  );

  if (
    previousEvaluation.verdict === "recommended" ||
    currentEvaluation.verdict !== "recommended"
  ) {
    return;
  }

  await createNotification(
    userId,
    {
      title: "Electronics Became Advisable",
      description:
        "The battery recovered to a safe level. Selected electronics are advisable again.",
      type: "normal",
    },
  );
};


// ------------------------------------------------------------
// HIGH LOAD WHILE BATTERY LOW
// ------------------------------------------------------------
//
// Fires when the shared evaluator rejects the current selection
// while SoC is at or below the 20% cutoff. The 10-minute
// notification cooldown protects against refires while the
// condition persists.
// ------------------------------------------------------------

const checkHighLoadWhileBatteryLow = async (
  userId: string,
  current: MonitoringRuleData,
): Promise<void> => {

  const level = current.battery_level ?? 0;

  if (
    level > 20 ||
    !isDbReadingFresh(current)
  ) {
    return;
  }

  const selection = await loadSelectionForRules(userId);

  if (selection.length <= 0) {
    return;
  }

  const evaluation = evaluateSelection(
    toSelectionBattery(current),
    selection,
    {
      deviceOnline: isDeviceOnline(
        current.device_status,
      ),
      readingFresh: true,
      alternativesLimit: 0,
    },
  );

  if (
    evaluation.status !== "ready" ||
    evaluation.verdict !== "notRecommended"
  ) {
    return;
  }

  await createNotification(
    userId,
    {
      title: "High Load While Battery Low",
      description:
        `Selected electronics draw about ${Math.round(evaluation.totalMidWatts)}W with a ${Math.round(evaluation.combinedPeakWatts)}W peak at ${level}% battery.`,
      type: "alert",
    },
  );
};


// ------------------------------------------------------------
// BATTERY STATUS CHANGED
// ------------------------------------------------------------

const checkBatteryStatusChanged =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      current.battery_status !==
        previous.battery_status
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Battery Status Changed",
          description:
            `The battery_status changed to ${current.battery_status}.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// DEVICE STATUS CHANGED
// ------------------------------------------------------------

const checkDeviceStatusChanged =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      current.device_status !==
        previous.device_status
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Device Status Changed",
          description:
            `The device_status changed to ${current.device_status}.`,
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ------------------------------------------------------------
// MONITORING DATA UPDATED
// ------------------------------------------------------------
//
// This is intentionally broad and cooldown-protected.
// It will not create a notification for every ESP32
// heartbeat.
// ------------------------------------------------------------

const checkMonitoringDataUpdated =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      previous !== null &&
      JSON.stringify(current) !==
        JSON.stringify(previous)
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Monitoring Data Updated",
          description:
            "A monitoring record has been updated for the user.",
          type: "normal",
        },
        UPDATE_NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ============================================================
// ALERT NOTIFICATION RULES
// ============================================================

// ------------------------------------------------------------
// BATTERY LEVEL AT RECOMMENDED CUTOFF
// ------------------------------------------------------------
//
// 20% or lower = approximately 80% DoD.
//
// This is an ALERT.
//
// IMPORTANT:
// This rule intentionally does NOT require the previous
// battery level to be above 20%.
//
// The notification itself is protected by the normal
// 10-minute cooldown.
//
// Therefore:
//
// 25% → 20%
// 50% → 20%
// 30% → 15%
// service starts at 20%
//
// can all trigger the alert.
//
// Repeated ESP32 updates while remaining at 20% or lower
// will not create notification storms because the cooldown
// prevents repeated inserts.
// ------------------------------------------------------------

const checkBatteryRecommendedCutoff =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.battery_level <= 20
    ) {

      console.log(
        "Battery cutoff condition detected:",
        {
          currentBatteryLevel:
            current.battery_level,
          previousBatteryLevel:
            previous?.battery_level ??
            null,
        },
      );

      await createNotification(
        userId,
        {
          title:
            "Battery Normal-Use Cutoff Reached",
          description:
            "Battery has reached 20% charge or 80% depth of discharge. Reduce power use and recharge soon.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY CRITICALLY LOW
// ------------------------------------------------------------
//
// Below 20% (strictly less than the 20% cutoff) so the
// cutoff fires once at exactly 20% and this fires when it
// drops further. Cooldown prevents storms while low.
// ------------------------------------------------------------

const checkBatteryCriticallyLow =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.battery_level <
        20 &&
      current.battery_level >
        0
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Critically Low",
          description:
            "Battery charge is below 20%. Recharge the battery immediately.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY EMPTY
// ------------------------------------------------------------

const checkBatteryEmpty =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.battery_level ===
        0 &&
      (
        previous === null ||
        previous.battery_level !==
          0
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Empty",
          description:
            "Battery has reached 0% charge or 100% depth of discharge. The BMS may disconnect the system.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY DISCHARGING AT LOW LEVEL
// ------------------------------------------------------------

const checkBatteryDischargingAtLowLevel =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.battery_level <=
        20 &&
      isBatteryDischarging(
        current.battery_status,
      ) &&
      (
        previous === null ||
        previous.battery_level >
          20 ||
        !isBatteryDischarging(
          previous.battery_status,
        )
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Discharging at Low Level",
          description:
            "The battery level is at or below 20% while the battery status is Discharging.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY DISCHARGING WITH UNSAFE DOD
// ------------------------------------------------------------

const checkBatteryDischargingWithUnsafeDoD =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      isBatteryDischarging(
        current.battery_status,
      ) &&
      current.dod_status ===
        "Unsafe" &&
      (
        previous === null ||
        !isBatteryDischarging(
          previous.battery_status,
        ) ||
        previous.dod_status !==
          "Unsafe"
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Discharging with Unsafe DoD",
          description:
            "The battery status is Discharging while dod_status is Unsafe.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY RUNTIME DEPLETED
// ------------------------------------------------------------

const checkBatteryRuntimeDepleted =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.time_remaining ===
        "0h 00m" &&
      (
        previous === null ||
        previous.time_remaining !==
          "0h 00m"
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Runtime Depleted",
          description:
            "The time_remaining value is 0h 00m.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY VOLTAGE ZERO
// ------------------------------------------------------------

const checkBatteryVoltageZero =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.voltage === 0 &&
      (
        previous === null ||
        previous.voltage !==
          0
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Voltage Reading Zero",
          description:
            "The voltage value is 0. This may indicate a disconnected sensor, unavailable reading, or battery measurement problem.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// SOLAR TEMPERATURE ZERO
// ------------------------------------------------------------

const checkSolarTemperatureZero =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.solar_temperature ===
        0 &&
      (
        previous === null ||
        previous.solar_temperature !==
          0
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Temperature Reading Zero",
          description:
            "The solar_temperature value is 0. This may indicate a missing or invalid temperature reading, depending on your sensor setup.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY CHARGING NOT DETECTED
// ------------------------------------------------------------
//
// This is evaluated when the battery is below 100% and
// is not Charging while solar input indicates that charging
// may reasonably be expected.
// ------------------------------------------------------------

const checkBatteryChargingNotDetected =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      isBatteryReadingError(
        current.battery_status,
      )
    ) {
      return;
    }

    if (
      current.battery_level <
        100 &&
      !isBatteryCharging(
        current.battery_status,
      ) &&
      current.solar_input > 0 &&
      (
        previous === null ||
        isBatteryCharging(
          previous.battery_status,
        ) ||
        previous.solar_input <=
          0
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Charging Not Detected",
          description:
            "The battery level is below 100%, but the battery status is not Charging when charging is expected.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// SOLAR INPUT UNAVAILABLE
// ------------------------------------------------------------
//
// This is only treated as an alert when the battery is
// Charging, because the provided rule says solar charging
// is expected in that condition.
// ------------------------------------------------------------

const checkSolarInputUnavailable =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      current.solar_input ===
        0 &&
      isBatteryCharging(
        current.battery_status,
      ) &&
      (
        previous === null ||
        previous.solar_input > 0 ||
        !isBatteryCharging(
          previous.battery_status,
        )
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Solar Input Unavailable",
          description:
            "The solar_input value is 0 while solar charging is expected.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// LOW SOLAR INPUT DURING CHARGING
// ------------------------------------------------------------

const checkLowSolarInputDuringCharging =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      isBatteryCharging(
        current.battery_status,
      ) &&
      current.solar_status ===
        "Low" &&
      (
        previous === null ||
        !isBatteryCharging(
          previous.battery_status,
        ) ||
        previous.solar_status !==
          "Low"
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Low Solar Input During Charging",
          description:
            "The battery status is Charging, but the solar status is Low.",
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// HIGH CURRENT LOAD
// ------------------------------------------------------------
//
// Transition-gated: fires on the upward crossing of the
// admin-published safe load threshold.
// ------------------------------------------------------------

export const checkHighCurrentLoad =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
    thresholdWatts: number,
  ) => {

    if (
      current.current_load >
        thresholdWatts &&
      (
        previous === null ||
        previous.current_load <=
          thresholdWatts
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "High Current Load",
          description:
            `Load at ${current.current_load}W exceeds the ${thresholdWatts}W safe limit.`,
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY VOLTAGE TOO LOW
// ------------------------------------------------------------
//
// Transition-gated: fires on the downward crossing of the
// admin-published minimum battery voltage.
// ------------------------------------------------------------

export const checkBatteryVoltageTooLow =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
    minVoltage: number,
  ) => {

    if (
      current.voltage <
        minVoltage &&
      (
        previous === null ||
        previous.voltage >=
          minVoltage
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Voltage Too Low",
          description:
            `Voltage at ${current.voltage}V is below the ${minVoltage}V safe minimum.`,
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// BATTERY VOLTAGE TOO HIGH
// ------------------------------------------------------------
//
// Transition-gated: fires on the upward crossing of the
// admin-published maximum battery voltage.
// ------------------------------------------------------------

export const checkBatteryVoltageTooHigh =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
    maxVoltage: number,
  ) => {

    if (
      current.voltage >
        maxVoltage &&
      (
        previous === null ||
        previous.voltage <=
          maxVoltage
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Voltage Too High",
          description:
            `Voltage at ${current.voltage}V is above the ${maxVoltage}V safe maximum.`,
          type: "alert",
        },
      );
    }
  };


// ------------------------------------------------------------
// INVALID TIME REMAINING
// ------------------------------------------------------------
//
// The database only requires non-whitespace text.
// Therefore, this service performs basic validation without
// assuming a particular runtime calculation format beyond
// the expected "0h 00m" style.
// ------------------------------------------------------------

const isValidTimeRemaining =
  (
    value: string,
  ): boolean => {

    if (
      typeof value !==
        "string" ||
      value.trim().length ===
        0
    ) {
      return false;
    }

    const pattern =
      /^\d+h\s+\d{2}m$/;

    return pattern.test(
      value.trim(),
    );
  };


const checkInvalidTimeRemaining =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    if (
      !isValidTimeRemaining(
        current.time_remaining,
      )
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Invalid Time Remaining",
          description:
            "The time_remaining field is empty or contains an invalid value.",
          type: "alert",
        },
        NOTIFICATION_COOLDOWN_MS,
      );

      return;
    }

    if (
      previous !== null &&
      !isValidTimeRemaining(
        previous.time_remaining,
      )
    ) {

      await createNotification(
        userId,
        {
          title:
            "Battery Runtime Updated",
          description:
            `The time_remaining value has been updated to ${current.time_remaining}.`,
          type: "normal",
        },
      );
    }
  };


// ============================================================
// PROCESS ALL MONITORING RULES
// ============================================================

const processMonitoringNotifications =
  async (
    userId: string,
    current: MonitoringRuleData,
    previous: MonitoringRuleData | null,
  ) => {

    try {

      // --------------------------------------------------------
      // NORMAL RULES
      // --------------------------------------------------------

      await checkDeviceOnline(
        userId,
        current,
        previous,
      );

      await checkDeviceOffline(
        userId,
        current,
        previous,
      );

      await checkBatteryCharging(
        userId,
        current,
        previous,
      );

      await checkBatteryDischarging(
        userId,
        current,
        previous,
      );

      await checkBatteryIdle(
        userId,
        current,
        previous,
      );

      await checkBatteryFullyCharged(
        userId,
        current,
        previous,
      );

      await checkBatteryLevelUpdated(
        userId,
        current,
        previous,
      );

      await checkSolarTemperatureStatus(
        userId,
        current,
        previous,
      );

      await checkSolarStatus(
        userId,
        current,
        previous,
      );

      await checkSolarInputState(
        userId,
        current,
        previous,
      );

      await checkSolarInputMilestone(
        userId,
        current,
      );

      await checkCurrentLoadState(
        userId,
        current,
        previous,
      );

      await checkCurrentLoadMilestone(
        userId,
        current,
      );

      await checkBatteryVoltageUpdated(
        userId,
        current,
        previous,
      );

      await checkBatteryRuntimeUpdated(
        userId,
        current,
        previous,
      );

      await checkWattHoursUpdated(
        userId,
        current,
        previous,
      );

      await checkDepthOfDischarge(
        userId,
        current,
        previous,
      );

      await checkBatteryStatusChanged(
        userId,
        current,
        previous,
      );

      await checkDeviceStatusChanged(
        userId,
        current,
        previous,
      );

      await checkMonitoringDataUpdated(
        userId,
        current,
        previous,
      );


      // --------------------------------------------------------
      // ALERT RULES
      // --------------------------------------------------------

      await checkBatteryRecommendedCutoff(
        userId,
        current,
        previous,
      );

      await checkBatteryCriticallyLow(
        userId,
        current,
        previous,
      );

      await checkBatteryEmpty(
        userId,
        current,
        previous,
      );

      await checkBatteryDischargingAtLowLevel(
        userId,
        current,
        previous,
      );

      await checkBatteryDischargingWithUnsafeDoD(
        userId,
        current,
        previous,
      );

      await checkBatteryRuntimeDepleted(
        userId,
        current,
        previous,
      );

      await checkBatteryVoltageZero(
        userId,
        current,
        previous,
      );

      await checkSolarTemperatureZero(
        userId,
        current,
        previous,
      );

      await checkBatteryChargingNotDetected(
        userId,
        current,
        previous,
      );

      await checkSolarInputUnavailable(
        userId,
        current,
        previous,
      );

      await checkLowSolarInputDuringCharging(
        userId,
        current,
        previous,
      );

      await checkHighCurrentLoad(
        userId,
        current,
        previous,
        HIGH_LOAD_WATTS,
      );

      await checkBatteryVoltageTooLow(
        userId,
        current,
        previous,
        BATTERY_VOLTAGE_MIN,
      );

      await checkBatteryVoltageTooHigh(
        userId,
        current,
        previous,
        BATTERY_VOLTAGE_MAX,
      );

      await checkInvalidTimeRemaining(
        userId,
        current,
        previous,
      );

      await checkElectronicsBecameAdvisable(
        userId,
        current,
        previous,
      );

      await checkHighLoadWhileBatteryLow(
        userId,
        current,
      );

    } catch (error) {

      console.error(
        "Unexpected notification processing error:",
        error,
      );

    }
  };


// ============================================================
// HANDLE MONITORING UPDATE
// ============================================================

const processOneMonitoringUpdate =
  async (
    userId: string,
    monitoringData: MonitoringData,
  ) => {

    const previousMonitoringState =
      previousMonitoring;

    const currentMonitoring =
      toMonitoringRuleData(
        monitoringData,
        previousMonitoringState,
      );

    // Events are serialized in receipt order. Keep the
    // captured `previousMonitoringState`; no newer realtime
    // event can overwrite it while this event is evaluated.
    previousMonitoring =
      currentMonitoring;

    console.log(
      "Monitoring update received by notification service:",
      {
        userId,
        batteryLevel:
          currentMonitoring.battery_level,
        batteryStatus:
          currentMonitoring.battery_status,
        deviceStatus:
          currentMonitoring.device_status,
        solarInput:
          currentMonitoring.solar_input,
        currentLoad:
          currentMonitoring.current_load,
      },
    );

    await processMonitoringNotifications(
      userId,
      currentMonitoring,
      previousMonitoringState,
    );
  };


const processOneMonitoringRemoval =
  async (
    userId: string,
  ) => {

    previousMonitoring =
      null;

    await createNotificationWithCooldown(
      userId,
      {
        title:
          "Monitoring Record Missing",
        description:
          "No monitoring record is available for the user.",
        type:
          "alert",
      },
      NOTIFICATION_COOLDOWN_MS,
    );
  };


const drainPendingMonitoringEvents =
  async () => {

    if (notificationProcessing) {
      return;
    }

    notificationProcessing =
      true;

    try {

      while (
        pendingMonitoringEvents.length >
          0
      ) {

        const next =
          pendingMonitoringEvents.shift();

        if (!next) {
          continue;
        }

        // Sign-out / user-change resets invalidate anything
        // still queued for a previous account.
        if (
          currentUserId !==
            next.userId
        ) {
          continue;
        }

        try {

          if (
            next.kind ===
              "missing"
          ) {

            await processOneMonitoringRemoval(
              next.userId,
            );

          } else {

            await processOneMonitoringUpdate(
              next.userId,
              next.data,
            );

          }

        } catch (error) {

          // One malformed event must not prevent later Normal
          // or Alert transitions from being processed.
          console.error(
            "Unexpected monitoring event processing error:",
            error,
          );

        }
      }

    } finally {

      notificationProcessing =
        false;
    }
  };


const enqueueMonitoringEvent =
  async (
    event: PendingMonitoringEvent,
  ) => {

    if (
      currentUserId !==
        event.userId
    ) {
      return;
    }

    pendingMonitoringEvents.push(
      event,
    );

    await drainPendingMonitoringEvents();
  };


const handleMonitoringUpdate =
  async (
    monitoringData: MonitoringData,
  ) => {

    if (!currentUserId) {
      return;
    }

    await enqueueMonitoringEvent({
      kind:
        "updated",
      userId:
        currentUserId,
      data:
        monitoringData,
    });
  };


const handleMonitoringRemoved =
  async () => {

    if (!currentUserId) {
      return;
    }

    await enqueueMonitoringEvent({
      kind:
        "missing",
      userId:
        currentUserId,
    });
  };


// ============================================================
// CHECK MISSING MONITORING RECORD
// ============================================================

const checkMonitoringRecordMissing =
  async (
    userId: string,
  ) => {

    const result =
      await getMonitoringDataResult({
        forceRefresh: true,
        bypassCache: true,
      });

    // Only a verified empty result proves the record is
    // missing. Query errors / unauthenticated reads do not.
    if (result.status !== "empty") {
      return;
    }

    await createNotificationWithCooldown(
      userId,
      {
          title:
            "Monitoring Record Missing",
          description:
            "No monitoring record is available for the user.",
          type: "alert",
      },
      NOTIFICATION_COOLDOWN_MS,
    );
  };


// ============================================================
// CHECK LAST-SEEN STATUS
// ============================================================

const checkLastSeenStatus =
  async (
    userId: string,
  ) => {

    const data =
      await getCurrentMonitoringNotificationData(
        true,
      );

    if (data === null) {

      await checkMonitoringRecordMissing(
        userId,
      );

      return;
    }

    // ----------------------------------------------------------
    // DEVICE-ONLY GATE: monitoring-stale / last-seen / hardware
    // notifications fire ONLY while the DEVICE is online
    // (device_status === 'Online'). Not while the device is
    // offline, even if the app itself is connected to the
    // internet. Battery status etc. require an online device.
    // ----------------------------------------------------------
    if (!isDeviceOnline(data.device_status)) {

      return;
    }

    // ----------------------------------------------------------
    // MISSING LAST-SEEN TIMESTAMP
    // ----------------------------------------------------------

    if (
      data.last_seen ===
        null
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Missing Last-Seen Timestamp",
          description:
            "The last_seen value is null.",
          type: "alert",
        },
        NOTIFICATION_COOLDOWN_MS,
      );

      return;
    }

    // ----------------------------------------------------------
    // INVALID LAST-SEEN TIMESTAMP
    // ----------------------------------------------------------

    const lastSeenTime =
      new Date(
        data.last_seen,
      ).getTime();

    if (
      Number.isNaN(
        lastSeenTime,
      )
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Monitoring Data Stale",
          description:
            "The last_seen timestamp is invalid or older than the allowed monitoring interval.",
          type: "alert",
        },
        NOTIFICATION_COOLDOWN_MS,
      );

      return;
    }

    // ----------------------------------------------------------
    // STALE MONITORING
    // ----------------------------------------------------------

    const elapsed =
      Date.now() -
      lastSeenTime;

    if (
      elapsed >
      STALE_MONITORING_INTERVAL_MS
    ) {

      await createNotificationWithCooldown(
        userId,
        {
          title:
            "Monitoring Data Stale",
          description:
            "The last_seen timestamp is older than the allowed monitoring interval.",
          type: "alert",
        },
        NOTIFICATION_COOLDOWN_MS,
      );
    }
  };


// ============================================================
// START STALE MONITORING CHECK
// ============================================================

const startStaleMonitoringCheck =
  (
    userId: string,
  ) => {

    if (
      staleMonitoringTimer
    ) {

      clearInterval(
        staleMonitoringTimer,
      );
    }

    staleMonitoringTimer =
      setInterval(
        () => {

          checkLastSeenStatus(
            userId,
          ).catch(
            (error) => {

              console.error(
                "Error checking monitoring freshness:",
                error,
              );
            },
          );

        },
        STALE_MONITORING_INTERVAL_MS,
      );
  };


// ============================================================
// STOP STALE MONITORING CHECK
// ============================================================

const stopStaleMonitoringCheck =
  () => {

    if (
      staleMonitoringTimer
    ) {

      clearInterval(
        staleMonitoringTimer,
      );

      staleMonitoringTimer =
        null;
    }
  };


// ============================================================
// RESET INTERNAL STATE
// ============================================================

const resetNotificationState =
  () => {

    previousMonitoring =
      null;

    currentUserId =
      null;

    pendingMonitoringEvents =
      [];

    notificationCooldowns.clear();

    milestoneState.solarInputMilestone =
      0;

    milestoneState.currentLoadMilestone =
      0;
  };


// ============================================================
// UNSUBSCRIBE FROM MONITORING
// ============================================================

export const unsubscribeFromNotificationMonitoring =
  async () => {

    if (monitoringSubscription) {
      monitoringSubscription.stop();
      monitoringSubscription = null;
    }

    if (
      monitoringChannel
    ) {

      await supabase.removeChannel(
        monitoringChannel,
      );

    monitoringChannel =
      null;
    }

    await stopComponentsNotificationWatcher();

    stopStaleMonitoringCheck();

    resetNotificationState();
  };


// ============================================================
// COMPONENT STATUS RULES
// ============================================================
//
// Components change independently of monitoring rows, so
// they get their own watcher on the components table.
// Titles stay fixed (live names go in description) so
// cooldown keys stay stable.
// ============================================================

interface ComponentStatusPayload {
  component_id?: string;
  component_name?: string;
  status?: boolean;
  user_id?: string;
}

const isComponentDeviceOnline = async (
  userId: string,
): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from("monitoring")
      .select('"ESP32 Status"')
      .eq("user_id", userId)
      .maybeSingle();

    if (error) return false;

    const monitoring = data as
      | { "ESP32 Status"?: string | null }
      | null;

    return monitoring?.["ESP32 Status"] === "Online";
  } catch {
    return false;
  }
};

const isComponentInactive = async (
  userId: string,
  componentName: string,
): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from("components")
      .select("status")
      .eq("user_id", userId)
      .eq("component_name", componentName)
      .maybeSingle();

    if (error) return false;

    return (
      (data as { status?: boolean } | null)
        ?.status === false
    );
  } catch {
    return false;
  }
};

const isComponentActive = async (
  userId: string,
  componentName: string,
): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from("components")
      .select("status")
      .eq("user_id", userId)
      .eq("component_name", componentName)
      .maybeSingle();

    if (error) return false;

    return (
      (data as { status?: boolean } | null)
        ?.status === true
    );
  } catch {
    return false;
  }
};

const createComponentInactiveNotification = async (
  userId: string,
  componentNameInput: string,
): Promise<void> => {
  const componentName =
    componentNameInput.trim() || "Component";

  if (!(await isComponentDeviceOnline(userId))) {
    return;
  }

  if (
    !(await isComponentInactive(
      userId,
      componentName,
    ))
  ) {
    return;
  }

  // Recheck online immediately before creating an alert.
  if (!(await isComponentDeviceOnline(userId))) {
    return;
  }

  await createNotification(
    userId,
    {
      title: "Component Went Inactive",
      description:
        `${componentName} changed from Active to Inactive.`,
      type: "alert",
      dedupeKey: componentName,
    },
  );
};

const checkComponentStatusTransition = async (
  userId: string,
  previous: ComponentStatusPayload | null,
  current: ComponentStatusPayload,
): Promise<void> => {
  const previousStatus = previous?.status;
  const currentStatus = current.status;
  const componentName =
    current.component_name ?? "Component";

  if (currentStatus !== true && currentStatus !== false) {
    return;
  }

  if (!(await isComponentDeviceOnline(userId))) {
    return;
  }

  if (
    previousStatus === true &&
    currentStatus === false
  ) {
    await createComponentInactiveNotification(
      userId,
      componentName,
    );

    return;
  }

  if (
    previousStatus === false &&
    currentStatus === true
  ) {
    if (
      !(await isComponentActive(
        userId,
        componentName,
      ))
    ) {
      return;
    }

    if (!(await isComponentDeviceOnline(userId))) {
      return;
    }

    await createNotification(
      userId,
      {
        title: "Component Back Online",
        description:
          `${componentName} changed from Inactive to Active.`,
        type: "normal",
        dedupeKey: componentName,
      },
    );
  }
};

const reportInactiveComponentsOnline = async (
  userId: string,
): Promise<void> => {
  if (!(await isComponentDeviceOnline(userId))) {
    return;
  }

  try {
    const { data, error } = await supabase
      .from("components")
      .select("component_name, status")
      .eq("user_id", userId)
      .eq("status", false)
      .order("component_name", { ascending: true });

    if (error || !Array.isArray(data)) return;

    for (const component of data as {
      component_name?: string;
      status?: boolean;
    }[]) {
      if (
        component.status !== false ||
        typeof component.component_name !== "string" ||
        !component.component_name.trim()
      ) {
        continue;
      }

      await createComponentInactiveNotification(
        userId,
        component.component_name,
      );
    }
  } catch (error) {
    console.error(
      "Error reporting inactive components:",
      error instanceof Error
        ? error.message
        : error,
    );
  }
};

const startComponentsNotificationWatcher =
  async (
    userId: string,
  ): Promise<void> => {

    // Tear down any previous generation first (user change /
    // restart): the helper removes the channel and cancels
    // pending retries, so generations never overlap.
    if (componentsSubscription) {
      componentsSubscription.stop();
      componentsSubscription = null;
    }

    const topic = `notification-components-${userId}`;

    componentsSubscription = subscribeResilientChannel({
      topic,
      label: "Notification service components",
      build: (base) =>
        base.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "components",
            filter:
              `user_id=eq.${userId}`,
          },
          async (payload) => {
            if (payload.eventType === "DELETE") {
              return;
            }

            const current =
              payload.new as ComponentStatusPayload | null;

            if (!current) {
              return;
            }

            if (payload.eventType === "INSERT") {
              if (
                current.status === false &&
                typeof current.component_name ===
                  "string" &&
                current.component_name.trim()
              ) {
                await createComponentInactiveNotification(
                  userId,
                  current.component_name,
                );
              }

              return;
            }

            const previous =
              payload.old as ComponentStatusPayload | null;

            await checkComponentStatusTransition(
              userId,
              previous,
              current,
            );
          },
        ),
      isAlive: () => currentUserId === userId,
      onChannel: (channel) => {
        componentsChannel = channel;
      },
      onSubscribed: () => {
        console.log(
          "Notification service components watcher subscribed.",
        );
      },
    });
  };

const stopComponentsNotificationWatcher =
  async (): Promise<void> => {

    if (componentsSubscription) {
      componentsSubscription.stop();
      componentsSubscription = null;
    }

    if (
      componentsChannel
    ) {

      await supabase.removeChannel(
        componentsChannel,
      );

      componentsChannel =
        null;
    }
  };


// ============================================================
// START MONITORING NOTIFICATION WATCHER
// ============================================================

const reconcileMonitoringOnReconnect =
  async (
    userId: string,
  ): Promise<void> => {

    if (currentUserId !== userId) {
      return;
    }

    const result =
      await getMonitoringDataResult({
        forceRefresh: true,
        bypassCache: true,
      });

    if (currentUserId !== userId) {
      return;
    }

    if (result.status === "ok") {
      await handleMonitoringUpdate(
        result.data,
      );
      return;
    }

    if (result.status === "empty") {
      await handleMonitoringRemoved();
      return;
    }

    // A failed re-read is not proof that hardware changed.
    // Keep the last known baseline and let realtime / retry
    // reconnect reconcile again.
    console.warn(
      "Monitoring reconnect reconciliation failed:",
      result.status === "error"
        ? (result.message ??
          "Query failed")
        : result.status,
    );
  };


export const startMonitoringNotificationWatcher =
  async () => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      console.warn(
        "Notification service could not start because there is no authenticated user.",
      );

      return null;
    }

    // ----------------------------------------------------------
    // PREVENT DUPLICATE CHANNEL FOR SAME USER
    // ----------------------------------------------------------

    if (
      monitoringChannel &&
      currentUserId ===
        user.id
    ) {

      return monitoringChannel;
    }

    // Stop any previous generation first (user change /
    // restart): the helper removes its channel and cancels
    // pending retries, so generations never overlap. Matching
    // leftovers inside the helper are removed and rebuilt, so
    // StrictMode remounts still avoid stacking duplicates.

    if (monitoringSubscription) {
      monitoringSubscription.stop();
      monitoringSubscription = null;
    }

    stopStaleMonitoringCheck();

    resetNotificationState();

    currentUserId =
      user.id;

    // Stable per-user topic (no Date.now) so login bursts and
    // StrictMode remounts rebuild instead of stacking duplicates.
    const stableTopic = `notification-monitoring-${user.id}`;

    // ----------------------------------------------------------
    // GET INITIAL MONITORING DATA
    // ----------------------------------------------------------

    const initialMonitoring =
      await getCurrentMonitoringNotificationData(
        true,
      );

    if (
      initialMonitoring ===
        null
    ) {

      await checkMonitoringRecordMissing(
        user.id,
      );

    } else {

      // --------------------------------------------------------
      // INITIAL STATE
      // --------------------------------------------------------
      //
      // The initial state is stored as the baseline.
      //
      // Unlike the previous implementation, the battery cutoff
      // condition is also checked immediately. This means that
      // if the service starts while the battery is already at
      // 20% or lower, the alert can still be generated.
      //
      // The normal notification cooldown prevents repeated
      // notifications from ESP32 heartbeat updates.
      // --------------------------------------------------------

      const initialRuleMonitoring =
        toMonitoringRuleData(
          initialMonitoring,
        );

      previousMonitoring =
        initialRuleMonitoring;

      milestoneState.solarInputMilestone =
        Math.floor(
          initialRuleMonitoring.solar_input /
            SOLAR_INPUT_MILESTONE_WATTS,
        ) *
        SOLAR_INPUT_MILESTONE_WATTS;

      milestoneState.currentLoadMilestone =
        Math.floor(
          initialRuleMonitoring.current_load /
            CURRENT_LOAD_MILESTONE_WATTS,
        ) *
        CURRENT_LOAD_MILESTONE_WATTS;

      // --------------------------------------------------------
      // CHECK BATTERY CUTOFF ON INITIAL LOAD
      // --------------------------------------------------------
      //
      // This specifically ensures that a manually entered
      // battery value of 20% or lower is recognized even when
      // the notification service was started after the value
      // was already changed.
      // --------------------------------------------------------

      await checkBatteryRecommendedCutoff(
        user.id,
        initialRuleMonitoring,
        null,
      );

      if (
        initialRuleMonitoring.device_status ===
        "Online"
      ) {
        await reportInactiveComponentsOnline(
          user.id,
        );
      }
    }

    // ----------------------------------------------------------
    // START LAST-SEEN MONITORING
    // ----------------------------------------------------------

    startStaleMonitoringCheck(
      user.id,
    );

    // ----------------------------------------------------------
    // SUBSCRIBE TO USER'S MONITORING ROW
    // ----------------------------------------------------------

    monitoringSubscription = subscribeResilientChannel({
      topic: stableTopic,
      label: "Notification service monitoring",
      build: (base) =>
        base.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "monitoring",
            filter:
              `user_id=eq.${user.id}`,
          },
          async (payload) => {

            if (payload.eventType === "DELETE") {
              console.log(
                "Notification service received monitoring Realtime DELETE.",
              );

              await handleMonitoringRemoved();
              return;
            }

            const updatedData =
              isMonitoringRow(payload.new)
                ? normalizeMonitoringRow(
                    payload.new,
                  )
                : await getCurrentMonitoringNotificationData(
                    true,
                  );

            if (!updatedData) {
              return;
            }

            console.log(
              "Notification service received monitoring Realtime event:",
              {
                eventType:
                  payload.eventType,
                batteryLevel:
                  updatedData.battery_level,
                batteryStatus:
                  updatedData.battery_status,
                deviceStatus:
                  updatedData.device_status,
              },
            );

            await handleMonitoringUpdate(
              updatedData,
            );
          },
        ),
      isAlive: () => currentUserId === user.id,
      onChannel: (channel) => {
        monitoringChannel = channel;
      },
      onSubscribed: () => {
        console.log(
          "Notification service monitoring watcher subscribed.",
        );

        // Catch up on changes missed while disconnected.
        void reconcileMonitoringOnReconnect(
          user.id,
        ).catch((error) => {
          console.error(
            "Monitoring reconnect reconciliation error:",
            error,
          );
        });
      },
    });

    await startComponentsNotificationWatcher(
      user.id,
    );

    return monitoringChannel;
  };


// ============================================================
// STOP MONITORING NOTIFICATION WATCHER
// ============================================================

export const stopMonitoringNotificationWatcher =
  async () => {

    await unsubscribeFromNotificationMonitoring();
  };


// ============================================================
// INITIALIZE NOTIFICATION SERVICE
// ============================================================
//
// This function connects the notification service to the
// Supabase authentication lifecycle.
//
// SIGNED_IN:
// Start monitoring watcher for that user.
//
// SIGNED_OUT:
// Stop the watcher and clear the previous state.
//
// TOKEN_REFRESHED:
// Keep the current user's watcher active.
//
// USER_UPDATED:
// Keep the current user's watcher active.
// ============================================================

export const initializeNotificationService =
  async () => {

    if (
      notificationServiceStarted
    ) {
      return;
    }

    notificationServiceStarted =
      true;

    // ----------------------------------------------------------
    // START FOR CURRENTLY AUTHENTICATED USER
    // ----------------------------------------------------------

    const currentUser =
      await getAuthenticatedUser();

    if (
      currentUser
    ) {

      await startMonitoringNotificationWatcher();
    }

    // ----------------------------------------------------------
    // LISTEN FOR AUTH STATE CHANGES
    // ----------------------------------------------------------

    const {
      data,
    } =
      supabase.auth.onAuthStateChange(
        async (
          event,
          session,
        ) => {

          try {

            if (
              event ===
              "SIGNED_IN"
            ) {

              if (
                session?.user
              ) {

                await startMonitoringNotificationWatcher();
              }

              return;
            }

            if (
              event ===
              "SIGNED_OUT"
            ) {

              await stopMonitoringNotificationWatcher();

              return;
            }

            if (
              event ===
              "USER_UPDATED"
            ) {

              if (
                session?.user
              ) {

                await startMonitoringNotificationWatcher();
              }

              return;
            }

            if (
              event ===
              "TOKEN_REFRESHED"
            ) {

              if (
                session?.user &&
                currentUserId !==
                  session.user.id
              ) {

                await startMonitoringNotificationWatcher();
              }
            }

          } catch (error) {

            console.error(
              "Notification service auth state error:",
              error,
            );
          }
        },
      );

    authSubscription =
      data.subscription;
  };


// ============================================================
// SHUTDOWN NOTIFICATION SERVICE
// ============================================================

export const shutdownNotificationService =
  async () => {

    await stopMonitoringNotificationWatcher();

    if (
      authSubscription
    ) {

      authSubscription.unsubscribe();

      authSubscription =
        null;
    }

    notificationServiceStarted =
      false;
  };


// ============================================================
// GET USER NOTIFICATIONS
// ============================================================
//
// This fetches notifications belonging only to the currently
// authenticated user.
//
// It follows the same user identity concept used by
// monitoringService.ts.
// ============================================================

export const getUserNotifications =
  async (): Promise<
    NotificationData[]
  > => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return [];
    }

    const {
      data,
      error,
    } = await supabase
      .from("notifications")
      .select(`
        notif_id,
        user_id,
        title,
        description,
        type,
        read,
        created_at
      `)
      .eq(
        "user_id",
        user.id,
      )
      .order(
        "created_at",
        {
          ascending: false,
        },
      );

    if (error) {

      console.error(
        "Error loading user notifications:",
        error.message,
      );

      return [];
    }

    return (
      data as NotificationData[]
    );
  };


// ============================================================
// GET UNREAD NOTIFICATIONS
// ============================================================

export const getUnreadNotifications =
  async (): Promise<
    NotificationData[]
  > => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return [];
    }

    const {
      data,
      error,
    } = await supabase
      .from("notifications")
      .select(`
        notif_id,
        user_id,
        title,
        description,
        type,
        read,
        created_at
      `)
      .eq(
        "user_id",
        user.id,
      )
      .eq(
        "read",
        false,
      )
      .order(
        "created_at",
        {
          ascending: false,
        },
      );

    if (error) {

      console.error(
        "Error loading unread notifications:",
        error.message,
      );

      return [];
    }

    return (
      data as NotificationData[]
    );
  };


// ============================================================
// GET UNREAD NOTIFICATION COUNT
// ============================================================

export const getUnreadNotificationCount =
  async (): Promise<number> => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return 0;
    }

    const {
      count,
      error,
    } = await supabase
      .from("notifications")
      .select(
        "notif_id",
        {
          count:
            "exact",
          head:
            true,
        },
      )
      .eq(
        "user_id",
        user.id,
      )
      .eq(
        "read",
        false,
      );

    if (error) {

      console.error(
        "Error loading unread notification count:",
        error.message,
      );

      return 0;
    }

    return count ?? 0;
  };


// ============================================================
// MARK NOTIFICATION AS READ
// ============================================================
//
// RLS ensures that the user can only update a notification
// whose user_id matches auth.uid().
// ============================================================

export const markNotificationAsRead =
  async (
    notificationId: string,
  ): Promise<boolean> => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return false;
    }

    const {
      error,
    } = await supabase
      .from("notifications")
      .update({
        read: true,
      })
      .eq(
        "notif_id",
        notificationId,
      )
      .eq(
        "user_id",
        user.id,
      );

    if (error) {

      console.error(
        "Error marking notification as read:",
        error.message,
      );

      return false;
    }

    return true;
  };


// ============================================================
// MARK ALL USER NOTIFICATIONS AS READ
// ============================================================

export const markAllNotificationsAsRead =
  async (): Promise<boolean> => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return false;
    }

    const {
      error,
    } = await supabase
      .from("notifications")
      .update({
        read: true,
      })
      .eq(
        "user_id",
        user.id,
      )
      .eq(
        "read",
        false,
      );

    if (error) {

      console.error(
        "Error marking all notifications as read:",
        error.message,
      );

      return false;
    }

    return true;
  };


// ============================================================
// DELETE USER NOTIFICATION
// ============================================================
//
// This function is intentionally included only for a future
// UI that may allow users to delete individual notifications.
//
// It remains protected by user_id = auth.uid().
// ============================================================

export const deleteNotification =
  async (
    notificationId: string,
  ): Promise<boolean> => {

    const user =
      await getAuthenticatedUser();

    if (!user) {
      return false;
    }

    const {
      error,
    } = await supabase
      .from("notifications")
      .delete()
      .eq(
        "notif_id",
        notificationId,
      )
      .eq(
        "user_id",
        user.id,
      );

    if (error) {

      console.error(
        "Error deleting notification:",
        error.message,
      );

      return false;
    }

    return true;
  };


// ============================================================
// EXPLICIT INITIALIZATION
// ============================================================
//
// No auto-init on import: the dashboard layout starts the
// service explicitly once AuthContext reports isSignedIn.
// This avoids getUser() probes on the login screen, fresh
// installs, or before session restore completes (previously
// logged "Auth session missing!" on every cold start).
//
// The service remains independent from ChartCard.tsx.
// ============================================================
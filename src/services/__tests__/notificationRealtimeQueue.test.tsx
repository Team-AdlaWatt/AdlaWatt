import {
  startMonitoringNotificationWatcher,
  stopMonitoringNotificationWatcher,
} from "@/services/notificationService";
import type {
  MonitoringData,
} from "@/services/monitoringSchema";
import {
  getAuthenticatedUserSafe,
  supabase,
} from "@/lib/supabase";
import {
  subscribeResilientChannel,
} from "@/services/realtimeResubscribe";

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(),
  supabase: {
    from: jest.fn(),
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

jest.mock("@/services/realtimeResubscribe", () => ({
  subscribeResilientChannel: jest.fn(),
}));

jest.mock("@/services/alertEmailService", () => ({
  sendAlertEmail: jest.fn(async () => ({
    success: true,
    recipient: null,
  })),
}));

jest.mock("@/services/osNotifications", () => ({
  presentOsNotification: jest.fn(async () => true),
}));

jest.mock(
  "@/services/monitoringSchema",
  () => {
    const actual =
      jest.requireActual<
        typeof import("@/services/monitoringSchema")
      >("@/services/monitoringSchema");

    return {
      ...actual,
      isMonitoringRow: jest.fn(() => true),
      normalizeMonitoringRow: jest.fn(
        (row: MonitoringData) => row,
      ),
    };
  },
);

jest.mock("@/services/monitoringService", () => ({
  getMonitoringData: jest.fn(),
  getMonitoringDataResult: jest.fn(),
}));

const baseMonitoring: MonitoringData = {
  battery_level: 80,
  battery_status: "Idle",
  time_remaining: "5h 00m",
  voltage: 12.6,
  watt_hours: 500,
  current_load: 50,
  device_status: "Online",

  solar_input: 100,
  solar_status: "Moderate",
  solar_timer: "00:00:00",
  solar_voltage: 18,
  solar_current: 5,
  total_energy: 1200,
  cumulative_energy_input_wh: 1200,

  dod_status: "Safe",

  solar_temperature: 35,
  solar_temperature_status: "Nominal",

  interior_temp: 28,
  interior_temp_status: "Nominal",

  ac_voltage: null,
  ac_current: null,

  last_seen: "2026-12-09T00:00:00.000Z",
  heartbeat_expires_at:
    "2099-01-01T00:00:00.000Z",
};

type InsertRow = {
  title?: unknown;
  type?: unknown;
  read?: unknown;
  user_id?: unknown;
  [key: string]: unknown;
};

test("overlapping monitoring events preserve both Normal and Alert transitions in order", async () => {
  const inserts: InsertRow[] = [];
  let insertCalls = 0;
  let releaseFirstInsert!: () => void;
  let markFirstInsertStarted!: () => void;

  const firstInsertBlocked = new Promise<void>(
    (resolve) => {
      releaseFirstInsert = resolve;
    },
  );
  const firstInsertStarted = new Promise<void>(
    (resolve) => {
      markFirstInsertStarted = resolve;
    },
  );

  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn(async () => ({
      data: null,
      error: null,
    })),
    insert: jest.fn(
      async (row: InsertRow) => {
        inserts.push(row);
        insertCalls += 1;

        if (insertCalls === 1) {
          markFirstInsertStarted();
          await firstInsertBlocked;
        }

        return { error: null };
      },
    ),
  };

  (
    supabase.from as unknown as jest.Mock
  ).mockReturnValue(query);
  (
    supabase.auth.getSession as unknown as jest.Mock
  ).mockResolvedValue({
    data: {
      session: { user: { id: "user-1" } },
    },
    error: null,
  });
  (
    supabase.removeChannel as unknown as jest.Mock
  ).mockResolvedValue({ error: null });
  (
    getAuthenticatedUserSafe as unknown as jest.Mock
  ).mockResolvedValue({ id: "user-1" });

  const {
    getMonitoringData,
    getMonitoringDataResult,
  } = jest.requireMock(
    "@/services/monitoringService",
  ) as {
    getMonitoringData: jest.Mock;
    getMonitoringDataResult: jest.Mock;
  };

  getMonitoringData.mockResolvedValue(baseMonitoring);
  getMonitoringDataResult.mockResolvedValue({
    status: "empty",
  });

  let monitoringListener!: (
    payload: Record<string, unknown>,
  ) => Promise<void>;

  (
    subscribeResilientChannel as unknown as jest.Mock
  ).mockImplementation(
    (options: {
      topic: string;
      build: (base: unknown) => unknown;
    }) => {
      const base: { on: jest.Mock } = {
        on: jest.fn(),
      };

      base.on.mockImplementation(
        (
          _kind: string,
          _filter: unknown,
          callback: (
            payload: Record<string, unknown>,
          ) => Promise<void>,
        ) => {
          if (
            options.topic.startsWith(
              "notification-monitoring-",
            )
          ) {
            monitoringListener = callback;
          }

          return base;
        },
      );

      options.build(base);

      return {
        stop: jest.fn(),
      };
    },
  );

  try {
    await startMonitoringNotificationWatcher();

    const eventA = {
      ...baseMonitoring,
      last_seen: "2026-12-09T00:00:01.000Z",
    };
    const eventB = {
      ...eventA,
      last_seen: "2026-12-09T00:00:02.000Z",
      battery_status: "Charging" as const,
      current_load: 900,
    };

    // Event A enters processing and blocks on its first insert.
    const firstEvent = monitoringListener({
      eventType: "UPDATE",
      new: eventA,
      old: baseMonitoring,
    });

    await firstInsertStarted;

    // B emits while A is in flight. It must neither be
    // dropped nor overwrite A's baseline.
    const secondEvent = monitoringListener({
      eventType: "UPDATE",
      new: eventB,
      old: eventA,
    });

    await secondEvent;

    releaseFirstInsert();
    await firstEvent;

    const normalCharging = inserts.find(
      (row) => row.title === "Battery Charging",
    );
    const alertHighLoad = inserts.find(
      (row) => row.title === "High Current Load",
    );

    expect(normalCharging).toMatchObject({
      type: "normal",
      read: false,
      user_id: "user-1",
    });
    expect(alertHighLoad).toMatchObject({
      type: "alert",
      read: false,
      user_id: "user-1",
    });

    const relevantTitles = inserts
      .map((row) => row.title)
      .filter((title) =>
        [
          "Battery Charging",
          "High Current Load",
        ].includes(String(title)),
      );

    expect(relevantTitles).toEqual([
      "Battery Charging",
      "High Current Load",
    ]);

    // No duplicated replay after both queued events settle.
    expect(
      inserts.filter(
        (row) =>
          row.title === "Battery Charging",
      ),
    ).toHaveLength(1);
    expect(
      inserts.filter(
        (row) =>
          row.title === "High Current Load",
      ),
    ).toHaveLength(1);
  } finally {
    releaseFirstInsert();
    await stopMonitoringNotificationWatcher();
  }
});

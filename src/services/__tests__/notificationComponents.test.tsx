import {
  startMonitoringNotificationWatcher,
  stopMonitoringNotificationWatcher,
} from "@/services/notificationService";
import type { MonitoringData } from "@/services/monitoringSchema";
import { supabase } from "@/lib/supabase";
import { subscribeResilientChannel } from "@/services/realtimeResubscribe";

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(async () => ({
    id: "user-1",
  })),
  supabase: {
    from: jest.fn(),
    auth: {
      getSession: jest.fn(async () => ({
        data: {
          session: { user: { id: "user-1" } },
        },
        error: null,
      })),
      onAuthStateChange: jest.fn(),
    },
    channel: jest.fn(),
    removeChannel: jest.fn(async () => ({ error: null })),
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

jest.mock("@/services/monitoringService", () => ({
  getMonitoringData: jest.fn(),
  getMonitoringDataResult: jest.fn(),
}));

jest.mock("@/services/monitoringSchema", () => {
  const actual = jest.requireActual<
    typeof import("@/services/monitoringSchema")
  >("@/services/monitoringSchema");

  return {
    ...actual,
    isMonitoringRow: jest.fn(() => true),
    normalizeMonitoringRow: jest.fn(
      (row: MonitoringData) => row,
    ),
  };
});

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
  heartbeat_expires_at: "2099-01-01T00:00:00.000Z",
};

type InsertRow = {
  title?: unknown;
  description?: unknown;
  type?: unknown;
  user_id?: unknown;
  [key: string]: unknown;
};

interface MockQuery {
  select: jest.Mock;
  eq: jest.Mock;
  order: jest.Mock;
  limit: jest.Mock;
  maybeSingle: jest.Mock;
  insert: jest.Mock;
}

function mockDatabase({
  deviceOnline,
  inactiveComponents,
}: {
  deviceOnline: boolean;
  inactiveComponents: { component_name: string; status: boolean }[];
}) {
  let online = deviceOnline;
  const inserts: InsertRow[] = [];
  let componentsListener:
    | ((payload: Record<string, unknown>) => Promise<void>)
    | null = null;

  function makeQuery(table: string): MockQuery {
    let filters: [string, unknown][] = [];

    const query: MockQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn((column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      }),
      order: jest.fn(() => {
        if (table === "components") {
          return {
            data: inactiveComponents.filter(
              (component) => component.status === false,
            ),
            error: null,
          };
        }

        return query;
      }),
      limit: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn(async () => {
        if (table === "monitoring") {
          return {
            data: {
              "ESP32 Status": online
                ? "Online"
                : "Offline",
            },
            error: null,
          };
        }

        if (table === "components") {
          const name = filters.find(
            ([column]) => column === "component_name",
          )?.[1];
          const component = inactiveComponents.find(
            (item) => item.component_name === name,
          );

          return {
            data: component
              ? { status: component.status }
              : null,
            error: null,
          };
        }

        return { data: null, error: null };
      }),
      insert: jest.fn(async (row: InsertRow) => {
        inserts.push(row);
        return { error: null };
      }),
    };

    query.eq.mockImplementation(
      (column: string, value: unknown) => {
        filters = [...filters, [column, value]];
        return query;
      },
    );

    return query;
  }

  (
    supabase.from as unknown as jest.Mock
  ).mockImplementation((table: string) =>
    makeQuery(table),
  );

  (
    subscribeResilientChannel as unknown as jest.Mock
  ).mockImplementation(
    (options: {
      topic: string;
      build: (base: unknown) => unknown;
    }) => {
      const base = { on: jest.fn() };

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
              "notification-components-",
            )
          ) {
            componentsListener = callback;
          }

          return base;
        },
      );

      options.build(base);
      return { stop: jest.fn() };
    },
  );

  const {
    getMonitoringData,
  } = jest.requireMock("@/services/monitoringService") as {
    getMonitoringData: jest.Mock;
  };

  getMonitoringData.mockResolvedValue({
    ...baseMonitoring,
    device_status: online ? "Online" : "Offline",
  });

  return {
    inserts,
    inactiveComponents,
    getComponentsListener: () => componentsListener,
    setDeviceOnline: (value: boolean) => {
      online = value;
    },
  };
}

function inactiveInserts(inserts: InsertRow[]) {
  return inserts.filter(
    (row) => row.title === "Component Went Inactive",
  );
}

async function start() {
  await startMonitoringNotificationWatcher();
}

async function stop() {
  await stopMonitoringNotificationWatcher();
}

afterEach(async () => {
  await stop();
  jest.clearAllMocks();
});

test("online + currently inactive components emits one alert per component", async () => {
  const db = mockDatabase({
    deviceOnline: true,
    inactiveComponents: [
      { component_name: "DHT22", status: false },
      { component_name: "DHT11", status: false },
      { component_name: "5V DC Fan", status: false },
      { component_name: "ESP32", status: true },
    ],
  });

  await start();

  const emitted = inactiveInserts(db.inserts);
  expect(emitted).toHaveLength(3);
  expect(emitted.map((row) => String(row.description))).toEqual(
    expect.arrayContaining([
      "DHT22 changed from Active to Inactive.",
      "DHT11 changed from Active to Inactive.",
      "5V DC Fan changed from Active to Inactive.",
    ]),
  );
  expect(emitted.every((row) => row.type === "alert")).toBe(true);
});

test("offline + inactive components emits no inactive-component alert", async () => {
  const db = mockDatabase({
    deviceOnline: false,
    inactiveComponents: [
      { component_name: "DHT22", status: false },
      { component_name: "DHT11", status: false },
    ],
  });

  await start();
  expect(inactiveInserts(db.inserts)).toHaveLength(0);
});

test("online + component UPDATE true→false emits DHT22", async () => {
  const db = mockDatabase({
    deviceOnline: true,
    inactiveComponents: [],
  });

  await start();
  db.inserts.length = 0;

  db.inactiveComponents.push({
    component_name: "DHT22",
    status: false,
  });

  await db.getComponentsListener()?.({
    eventType: "UPDATE",
    old: { component_name: "DHT22", status: true },
    new: { component_name: "DHT22", status: false },
  });

  const dht22 = inactiveInserts(db.inserts).filter(
    (row) =>
      String(row.description).startsWith("DHT22"),
  );
  expect(dht22).toHaveLength(1);
  expect(dht22[0]).toMatchObject({ type: "alert" });
});

test("offline + component UPDATE true→false emits no inactive-component alert", async () => {
  const db = mockDatabase({
    deviceOnline: false,
    inactiveComponents: [],
  });

  await start();
  db.inserts.length = 0;

  db.inactiveComponents.push({
    component_name: "DHT22",
    status: false,
  });

  await db.getComponentsListener()?.({
    eventType: "UPDATE",
    old: { component_name: "DHT22", status: true },
    new: { component_name: "DHT22", status: false },
  });

  expect(inactiveInserts(db.inserts)).toHaveLength(0);
});

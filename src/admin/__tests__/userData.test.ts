// Admin user-detail data helper tests (pure functions).

import type {
  AdminUser,
  AdminUserDetail,
  AdminUserSeriesPoint,
} from "@/services/adminService";
import {
  batterySeriesPoints,
  detailRangeLabel,
  formatRelativeTime,
  formatUptimePercent,
  isUserOnline,
  userDisplayName,
  userHasHistory,
  userLiveTiles,
  userSeriesToFleetPoints,
  userSummaryTiles,
} from "@/admin/userData";

function user(
  partial: Partial<AdminUser> = {},
): AdminUser {
  return {
    id: "user-1",
    username: null,
    email: null,
    role: "household",
    created_at: null,
    onboarding_completed: false,
    monitor_id: null,
    device_status: null,
    battery_level: null,
    last_seen: null,
    last_recorded_at: null,
    samples_24h: 0,
    ...partial,
  };
}

function seriesPoint(
  partial: Partial<AdminUserSeriesPoint> & {
    bucket_start: string;
  },
): AdminUserSeriesPoint {
  return {
    avg_battery: 0,
    min_battery: 0,
    max_battery: 0,
    solar_wh: 0,
    avg_load_w: 0,
    load_wh: 0,
    sample_count: 1,
    ...partial,
  };
}

function detail(
  partial: Partial<AdminUserDetail> = {},
): AdminUserDetail {
  return {
    hours: 24,
    bucket_hours: 1,
    profile: {
      id: "user-1",
      username: "ana",
      email: "ana@example.com",
      role: "household",
      created_at: "2026-01-01T00:00:00Z",
      onboarding_completed: true,
    },
    live: {
      monitor_id: 7,
      battery_level: 87,
      battery_status: "Charging",
      device_status: "Online",
      last_seen: null,
      voltage: 12.6,
      current_load: 45.26,
      solar_input: 120.5,
      interior_temp: 28.44,
      time_remaining: "2h 30m",
      energy_input_wh: 0,
      energy_output_wh: 0,
    },
    summary: {
      sample_count: 0,
      first_at: null,
      last_at: null,
      avg_battery: null,
      min_battery: null,
      max_battery: null,
      avg_voltage: null,
      solar_wh: 0,
      load_wh: 0,
      avg_current_load: null,
      peak_current_load: null,
      avg_interior_temp: null,
      max_interior_temp: null,
      online_samples: 0,
      offline_samples: 0,
      low_battery_samples: 0,
    },
    series: [],
    ...partial,
  };
}

describe("user identity helpers", () => {
  test("prefers username, then email, then id", () => {
    expect(
      userDisplayName(
        user({ username: "ana", email: "a@b.c" }),
      ),
    ).toBe("ana");

    expect(
      userDisplayName(user({ email: "a@b.c" })),
    ).toBe("a@b.c");

    expect(userDisplayName(user({ id: "abc" }))).toBe(
      "abc",
    );
  });

  test("online check is case-insensitive", () => {
    expect(isUserOnline("Online")).toBe(true);
    expect(isUserOnline("online")).toBe(true);
    expect(isUserOnline("Offline")).toBe(false);
    expect(isUserOnline(null)).toBe(false);
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-12-06T12:00:00Z").getTime();

  test("returns a placeholder for missing/invalid input", () => {
    expect(formatRelativeTime(null, now)).toBe("—");
    expect(formatRelativeTime("nope", now)).toBe("—");
  });

  test("scales minutes, hours, and days", () => {
    expect(
      formatRelativeTime(
        "2026-12-06T11:59:40Z",
        now,
      ),
    ).toBe("Just now");

    expect(
      formatRelativeTime(
        "2026-12-06T11:45:00Z",
        now,
      ),
    ).toBe("15m ago");

    expect(
      formatRelativeTime(
        "2026-12-06T09:00:00Z",
        now,
      ),
    ).toBe("3h ago");

    expect(
      formatRelativeTime(
        "2026-12-03T12:00:00Z",
        now,
      ),
    ).toBe("3d ago");
  });
});

describe("formatUptimePercent", () => {
  test("rounds and clamps the online ratio", () => {
    expect(formatUptimePercent(0, 0)).toBe("—");
    expect(formatUptimePercent(9, 10)).toBe("90%");
    expect(formatUptimePercent(0, 10)).toBe("0%");
    expect(formatUptimePercent(12, 10)).toBe("100%");
  });
});

describe("detailRangeLabel", () => {
  test("maps ranges to human labels", () => {
    expect(detailRangeLabel(24)).toBe("Last 24 hours");
    expect(detailRangeLabel(168)).toBe("Last 7 days");
    expect(detailRangeLabel(720)).toBe("Last 30 days");
  });
});

describe("userSummaryTiles", () => {
  test("formats a populated window", () => {
    const tiles = userSummaryTiles({
      sample_count: 100,
      first_at: null,
      last_at: null,
      avg_battery: 82.4,
      min_battery: 20,
      max_battery: 100,
      avg_voltage: 12.345,
      solar_wh: 1500,
      load_wh: 240,
      avg_current_load: 40.44,
      peak_current_load: 88.8,
      avg_interior_temp: 29.44,
      max_interior_temp: 33,
      online_samples: 90,
      offline_samples: 10,
      low_battery_samples: 0,
    });

    expect(tiles.row1.map((tile) => tile.value)).toEqual([
      "82%",
      "1.5 kWh",
      "240.0 Wh",
      "88.8 W",
    ]);

    expect(tiles.row2.map((tile) => tile.value)).toEqual([
      "100",
      "90%",
      "12.35 V",
      "29.4 °C",
    ]);
  });

  test("uses placeholders when the window is empty", () => {
    const tiles = userSummaryTiles(null);

    expect(tiles.row1.map((tile) => tile.value)).toEqual([
      "—",
      "0.0 Wh",
      "0.0 Wh",
      "—",
    ]);

    expect(tiles.row2.map((tile) => tile.value)).toEqual([
      "0",
      "—",
      "—",
      "—",
    ]);
  });
});

describe("userLiveTiles", () => {
  test("formats the live monitoring snapshot", () => {
    const tiles = userLiveTiles(
      detail().live,
    );

    expect(tiles.row1.map((tile) => tile.value)).toEqual([
      "87%",
      "Online",
      "Charging",
      "45.3 W",
    ]);

    expect(tiles.row2[0].value).toBe("120.5 W");
    expect(tiles.row2[1].value).toBe("28.4 °C");
    expect(tiles.row2[2].value).toBe("2h 30m");
  });

  test("handles a missing snapshot without throwing", () => {
    const tiles = userLiveTiles(null);

    expect(tiles.row1.map((tile) => tile.value)).toEqual([
      "—",
      "—",
      "—",
      "—",
    ]);

    expect(tiles.row2[3].value).toBe("—");
  });
});

describe("series adapters", () => {
  test("maps detail series onto fleet history points", () => {
    const points = userSeriesToFleetPoints([
      seriesPoint({
        bucket_start: "2026-12-06T00:00:00Z",
        avg_battery: null,
        avg_load_w: null,
        solar_wh: 12,
        load_wh: 3,
        sample_count: 2,
      }),
    ]);

    expect(points).toEqual([
      {
        bucket_start: "2026-12-06T00:00:00Z",
        avg_battery: 0,
        solar_wh: 12,
        avg_load_w: 0,
        load_wh: 3,
        sample_count: 2,
      },
    ]);
  });

  test("battery points skip empty/null buckets", () => {
    const points = batterySeriesPoints(
      detail({
        series: [
          seriesPoint({
            bucket_start: "2026-12-06T00:00:00Z",
            avg_battery: 80,
          }),
          seriesPoint({
            bucket_start: "2026-12-06T01:00:00Z",
            avg_battery: null,
          }),
          seriesPoint({
            bucket_start: "2026-12-06T02:00:00Z",
            avg_battery: 70,
            sample_count: 0,
          }),
        ],
      }),
      24,
    );

    expect(points).toHaveLength(1);
    expect(points[0].value).toBe(80);
    expect(typeof points[0].label).toBe("string");
  });

  test("hasHistory needs both a summary count and a sampled bucket", () => {
    expect(userHasHistory(null)).toBe(false);

    expect(
      userHasHistory(
        detail({
          summary: {
            ...detail().summary,
            sample_count: 5,
          },
          series: [],
        }),
      ),
    ).toBe(false);

    expect(
      userHasHistory(
        detail({
          summary: {
            ...detail().summary,
            sample_count: 5,
          },
          series: [
            seriesPoint({
              bucket_start: "2026-12-06T00:00:00Z",
            }),
          ],
        }),
      ),
    ).toBe(true);
  });
});

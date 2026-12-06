// Admin user-history math tests. These mirror the SQL that the
// removed get_admin_user_detail() RPC used to run: window
// filtering, aggregates, and date_bin bucketing.

import {
  bucketHoursForDetailRange,
  bucketSamples,
  parseHistorySamples,
  summarizeSamples,
  type AdminHistorySample,
} from "@/admin/userHistory";

const NOW = Date.parse("2026-12-06T12:30:00Z");

function sample(
  partial: Partial<AdminHistorySample> & {
    recordedAt: number;
  },
): AdminHistorySample {
  return {
    battery: null,
    deviceStatus: null,
    currentLoad: null,
    energyInputWh: null,
    energyOutputWh: null,
    voltage: null,
    interiorTemp: null,
    ...partial,
  };
}

function isoToMs(iso: string): number {
  return Date.parse(iso);
}

describe("bucketHoursForDetailRange", () => {
  test("uses 1h / 6h / 24h buckets", () => {
    expect(bucketHoursForDetailRange(24)).toBe(1);
    expect(bucketHoursForDetailRange(168)).toBe(6);
    expect(bucketHoursForDetailRange(720)).toBe(24);
  });
});

describe("parseHistorySamples", () => {
  test("coerces numbers and keeps nulls", () => {
    const parsed = parseHistorySamples([
      {
        recorded_at: "2026-12-06T10:00:00Z",
        battery_level: "82.5",
        device_status: "Online",
        current_load: 40,
        energy_input_wh: "12.5",
        energy_output_wh: null,
        voltage: 12.4,
        interior_temp: 29,
      },
    ]);

    expect(parsed).toEqual([
      {
        recordedAt: isoToMs("2026-12-06T10:00:00Z"),
        battery: 82.5,
        deviceStatus: "Online",
        currentLoad: 40,
        energyInputWh: 12.5,
        energyOutputWh: null,
        voltage: 12.4,
        interiorTemp: 29,
      },
    ]);
  });

  test("drops malformed rows instead of throwing", () => {
    const parsed = parseHistorySamples([
      null,
      "nope",
      {},
      { recorded_at: "not-a-date" },
      { recorded_at: "2026-12-06T10:00:00Z" },
    ]);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].battery).toBeNull();
    expect(parsed[0].deviceStatus).toBeNull();
  });
});

describe("summarizeSamples", () => {
  const samples = [
    sample({
      recordedAt: isoToMs("2026-12-06T10:00:00Z"),
      battery: 80,
      deviceStatus: "Online",
      currentLoad: 40,
      energyInputWh: 100,
      energyOutputWh: 20,
      voltage: 12.345,
      interiorTemp: 30.25,
    }),
    sample({
      recordedAt: isoToMs("2026-12-06T11:00:00Z"),
      battery: 60,
      deviceStatus: "Offline",
      currentLoad: 20,
      energyInputWh: 50,
      energyOutputWh: 10,
      voltage: 12,
      interiorTemp: 28,
    }),
    sample({
      recordedAt: isoToMs("2026-12-06T12:00:00Z"),
      battery: 10,
      deviceStatus: "Online",
      energyOutputWh: 5,
    }),
    // Outside the 24h window.
    sample({
      recordedAt: isoToMs("2026-12-01T10:00:00Z"),
      battery: 5,
      deviceStatus: "Online",
      currentLoad: 999,
    }),
  ];

  test("aggregates the window and ignores older rows", () => {
    const summary = summarizeSamples(samples, 24, NOW);

    expect(summary.sample_count).toBe(3);
    expect(summary.first_at).toBe(
      "2026-12-06T10:00:00.000Z",
    );
    expect(summary.last_at).toBe(
      "2026-12-06T12:00:00.000Z",
    );
    expect(summary.avg_battery).toBe(50);
    expect(summary.min_battery).toBe(10);
    expect(summary.max_battery).toBe(80);
    expect(summary.avg_voltage).toBe(12.17);
    expect(summary.solar_wh).toBe(150);
    expect(summary.load_wh).toBe(35);
    expect(summary.avg_current_load).toBe(30);
    expect(summary.peak_current_load).toBe(40);
    expect(summary.avg_interior_temp).toBe(29.1);
    expect(summary.max_interior_temp).toBe(30.25);
    expect(summary.online_samples).toBe(2);
    expect(summary.offline_samples).toBe(1);
    expect(summary.low_battery_samples).toBe(1);
  });

  test("returns honest placeholders for an empty window", () => {
    const summary = summarizeSamples([], 24, NOW);

    expect(summary.sample_count).toBe(0);
    expect(summary.first_at).toBeNull();
    expect(summary.last_at).toBeNull();
    expect(summary.avg_battery).toBeNull();
    expect(summary.min_battery).toBeNull();
    expect(summary.max_battery).toBeNull();
    expect(summary.avg_voltage).toBeNull();
    expect(summary.solar_wh).toBe(0);
    expect(summary.load_wh).toBe(0);
    expect(summary.avg_current_load).toBeNull();
    expect(summary.peak_current_load).toBeNull();
    expect(summary.avg_interior_temp).toBeNull();
    expect(summary.max_interior_temp).toBeNull();
    expect(summary.online_samples).toBe(0);
    expect(summary.offline_samples).toBe(0);
    expect(summary.low_battery_samples).toBe(0);
  });
});

describe("bucketSamples", () => {
  test("aggregates rows into the same 1h bucket", () => {
    const series = bucketSamples(
      [
        sample({
          recordedAt: isoToMs("2026-12-06T10:10:00Z"),
          battery: 80,
          currentLoad: 5,
          energyInputWh: 10,
          energyOutputWh: 1,
        }),
        sample({
          recordedAt: isoToMs("2026-12-06T10:40:00Z"),
          battery: 60,
          currentLoad: 15,
          energyInputWh: 20,
          energyOutputWh: 2,
        }),
      ],
      24,
      NOW,
    );

    const ten = series.find(
      (point) =>
        point.bucket_start ===
        "2026-12-06T10:00:00.000Z",
    );

    expect(ten).toBeDefined();
    expect(ten?.avg_battery).toBe(70);
    expect(ten?.min_battery).toBe(60);
    expect(ten?.max_battery).toBe(80);
    expect(ten?.solar_wh).toBe(30);
    expect(ten?.load_wh).toBe(3);
    expect(ten?.avg_load_w).toBe(10);
    expect(ten?.sample_count).toBe(2);
  });

  test("24h range yields 25 one-hour buckets with empty gaps", () => {
    const series = bucketSamples([], 24, NOW);

    expect(series).toHaveLength(25);
    expect(series[0].bucket_start).toBe(
      "2026-12-05T12:00:00.000Z",
    );
    expect(series[24].bucket_start).toBe(
      "2026-12-06T12:00:00.000Z",
    );
    expect(
      series.every(
        (point) =>
          point.sample_count === 0 &&
          point.avg_battery === null &&
          point.solar_wh === 0,
      ),
    ).toBe(true);
  });

  test("7d range uses 6h buckets anchored at midnight", () => {
    const series = bucketSamples([], 168, NOW);

    expect(series).toHaveLength(29);

    for (const point of series) {
      const date = new Date(point.bucket_start);
      expect(date.getUTCHours() % 6).toBe(0);
      expect(date.getUTCMinutes()).toBe(0);
    }
  });

  test("30d range uses 24h buckets and spans 31 days", () => {
    const series = bucketSamples([], 720, NOW);

    expect(series).toHaveLength(31);
    expect(
      series.every((point) =>
        point.bucket_start.endsWith("T00:00:00.000Z"),
      ),
    ).toBe(true);
  });

  test("drops rows older than the selected window", () => {
    const series = bucketSamples(
      [
        sample({
          recordedAt: isoToMs("2026-12-01T10:00:00Z"),
          battery: 50,
          energyInputWh: 99,
        }),
      ],
      24,
      NOW,
    );

    expect(
      series.reduce(
        (total, point) => total + point.sample_count,
        0,
      ),
    ).toBe(0);
  });
});

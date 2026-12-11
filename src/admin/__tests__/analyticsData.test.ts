// Admin analytics data helper tests (pure functions).

import type { AdminFleetHistoryPoint } from "@/services/adminService";
import {
  bucketHoursForRange,
  fleetBatteryActivity,
  fleetSnapshotTiles,
  frequencyToRange,
  historyHasSamples,
  rangeToFrequency,
  summarizeLoad,
  summarizeSolar,
} from "@/admin/analyticsData";

function point(
  partial: Partial<AdminFleetHistoryPoint> & {
    bucket_start: string;
  },
): AdminFleetHistoryPoint {
  return {
    avg_battery: 0,
    solar_wh: 0,
    avg_load_w: 0,
    load_wh: 0,
    sample_count: 1,
    ...partial,
  };
}

describe("range <-> frequency", () => {
  test("maps household ranges to SegmentedRange values", () => {
    expect(rangeToFrequency(24)).toBe("Daily");
    expect(rangeToFrequency(168)).toBe("Weekly");
    expect(rangeToFrequency(720)).toBe("Monthly");
  });

  test("maps SegmentedRange values back to ranges", () => {
    expect(frequencyToRange("Daily")).toBe(24);
    expect(frequencyToRange("Weekly")).toBe(168);
    expect(frequencyToRange("Monthly")).toBe(720);
    // no admin Yearly; fall back to longest supported
    expect(frequencyToRange("Yearly")).toBe(720);
  });

  test("bucket hours match RPC binning", () => {
    expect(bucketHoursForRange(24)).toBe(1);
    expect(bucketHoursForRange(168)).toBe(6);
    expect(bucketHoursForRange(720)).toBe(24);
  });
});

describe("summarizeSolar", () => {
  test("converts bucket energy to average watts and sums collected", () => {
    // 1h buckets: solar_wh == average W for the hour
    const pts = [
      point({ bucket_start: "2026-01-01T00:00:00Z", solar_wh: 100 }),
      point({ bucket_start: "2026-01-01T01:00:00Z", solar_wh: 200 }),
      point({ bucket_start: "2026-01-01T02:00:00Z", solar_wh: 0, sample_count: 0 }),
    ];

    const s = summarizeSolar(pts, 24);

    expect(s.collectedWh).toBe(300);
    expect(s.peakW).toBe(200);
    expect(s.avgW).toBe(150); // empty bucket excluded from active avg
    expect(s.seriesW).toEqual([100, 200, 0]);
    expect(s.labels).toHaveLength(3);
  });

  test("6h and 24h buckets divide energy by bucket hours", () => {
    const six = summarizeSolar(
      [point({ bucket_start: "2026-01-01T00:00:00Z", solar_wh: 600 })],
      168,
    );
    expect(six.seriesW).toEqual([100]);

    const day = summarizeSolar(
      [point({ bucket_start: "2026-01-01T00:00:00Z", solar_wh: 2400 })],
      720,
    );
    expect(day.seriesW).toEqual([100]);
  });

  test("null input yields empty summary", () => {
    const s = summarizeSolar(null, 24);
    expect(s.seriesW).toEqual([]);
    expect(s.collectedWh).toBe(0);
    expect(s.peakW).toBe(0);
  });
});

describe("summarizeLoad", () => {
  test("uses avg_load_w (already watts) for the series", () => {
    const pts = [
      point({ bucket_start: "2026-01-01T00:00:00Z", avg_load_w: 0.5, load_wh: 0.5 }),
      point({ bucket_start: "2026-01-01T01:00:00Z", avg_load_w: 1.5, load_wh: 1.5 }),
    ];

    const s = summarizeLoad(pts, 24);

    expect(s.seriesW).toEqual([0.5, 1.5]);
    expect(s.peakW).toBe(1.5);
    expect(s.avgW).toBe(1);
    expect(s.collectedWh).toBe(2);
  });
});

describe("fleetBatteryActivity", () => {
  test("classifies rising/falling/flat buckets and counts cycles", () => {
    const pts = [
      point({ bucket_start: "2026-01-01T00:00:00Z", avg_battery: 50 }),
      point({ bucket_start: "2026-01-01T01:00:00Z", avg_battery: 60 }), // up
      point({ bucket_start: "2026-01-01T02:00:00Z", avg_battery: 70 }), // up
      point({ bucket_start: "2026-01-01T03:00:00Z", avg_battery: 55 }), // down -> pass-through
      point({ bucket_start: "2026-01-01T04:00:00Z", avg_battery: 55 }), // flat
      point({ bucket_start: "2026-01-01T05:00:00Z", avg_battery: 57 }), // up -> pass-through
    ];

    const a = fleetBatteryActivity(pts);
    const find = (k: string) => a.find((s) => s.key === k)!;

    expect(a.map((s) => s.key)).toEqual([
      "charging",
      "discharging",
      "pass-through",
      "idle",
    ]);
    expect(find("charging").value).toBe(3);
    expect(find("discharging").value).toBe(1);
    expect(find("idle").value).toBe(1);
    expect(find("pass-through").value).toBe(2);
  });

  test("ignores empty buckets and returns four zero slices when sparse", () => {
    const a = fleetBatteryActivity([
      point({ bucket_start: "2026-01-01T00:00:00Z", sample_count: 0 }),
    ]);

    expect(a).toHaveLength(4);
    expect(a.every((s) => s.value === 0 && s.percent === 0)).toBe(true);
    expect(a.find((s) => s.key === "idle")!.label).toBe("Idle");
  });

  test("flat battery counts as idle", () => {
    const a = fleetBatteryActivity([
      point({ bucket_start: "2026-01-01T00:00:00Z", avg_battery: 80 }),
      point({ bucket_start: "2026-01-01T01:00:00Z", avg_battery: 80 }),
      point({ bucket_start: "2026-01-01T02:00:00Z", avg_battery: 80.2 }),
    ]);

    expect(a.find((s) => s.key === "idle")!.value).toBe(2);
    expect(a.find((s) => s.key === "idle")!.percent).toBe(100);
  });
});

describe("fleetSnapshotTiles", () => {
  test("produces two rows of four with honest values", () => {
    const { row1, row2 } = fleetSnapshotTiles({
      device_count: 15,
      online_count: 12,
      avg_battery: 72.3,
      low_battery_count: 2,
      solar_wh_24h: 1200,
      load_w_avg: 0.6,
      load_wh_24h: 800,
      last_updated: null,
    });

    expect(row1).toHaveLength(4);
    expect(row2).toHaveLength(4);
    expect(row1[0]).toEqual({ label: "Battery", value: "72%" });
    expect(row1[1]).toEqual({ label: "Online", value: "12/15" });
    expect(row1[2]).toEqual({ label: "Devices", value: "15" });
    expect(row1[3]).toEqual({ label: "Low bat.", value: "2" });
    expect(row2[0].label).toBe("Solar 24h");
    expect(row2[1]).toEqual({ label: "Load avg", value: "0.6 W" });
    expect(row2[3]).toEqual({ label: "Updated", value: "—" });
  });

  test("null overview renders dashes/zeros", () => {
    const { row1 } = fleetSnapshotTiles(null);
    expect(row1[0].value).toBe("—");
    expect(row1[1].value).toBe("0/0");
  });
});

describe("historyHasSamples", () => {
  test("detects any non-empty bucket", () => {
    expect(historyHasSamples(null)).toBe(false);
    expect(historyHasSamples([])).toBe(false);
    expect(
      historyHasSamples([
        point({ bucket_start: "x", sample_count: 0 }),
      ]),
    ).toBe(false);
    expect(
      historyHasSamples([
        point({ bucket_start: "x", sample_count: 3 }),
      ]),
    ).toBe(true);
  });
});

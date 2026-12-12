// Battery reference constant unit tests.
//
// The recommendation engine, the battery gauge, and the
// electronics wattage caps all read these values, so they are
// pinned here to catch accidental drift. The capacity follows
// the 12.6 V x 60 Ah bank: 756 Wh.

import {
  BATTERY_CAPACITY_WH,
  BATTERY_MAX_ELECTRONICS_W,
  BATTERY_RESERVE_WH,
  BATTERY_USABLE_WH,
  LOAD_ACTIVE_MIN_W,
  LOAD_JUMP_MULTIPLIER,
  LOAD_STABLE_TOLERANCE_PCT,
  LOAD_STABLE_TOLERANCE_W,
  LOAD_STABLE_WINDOW_MS,
  LOAD_ZERO_HOLD_MS,
} from "@/constants/battery";

describe("battery reference constants", () => {
  test("capacity is the 756 Wh bank basis", () => {
    expect(BATTERY_CAPACITY_WH).toBe(756);
  });

  test("reserve is the 20% floor", () => {
    expect(BATTERY_RESERVE_WH).toBe(151.2);
    expect(BATTERY_RESERVE_WH).toBeCloseTo(
      BATTERY_CAPACITY_WH * 0.2,
      6,
    );
  });

  test("usable is the 80% window", () => {
    expect(BATTERY_USABLE_WH).toBe(604.8);
  });

  test("reserve + usable equals the full capacity", () => {
    expect(
      BATTERY_RESERVE_WH + BATTERY_USABLE_WH,
    ).toBeCloseTo(BATTERY_CAPACITY_WH, 6);
  });

  test("electronics cap is the 600 W electronics limit", () => {
    expect(BATTERY_MAX_ELECTRONICS_W).toBe(600);
  });

  test("no inverter allowance constants are exported", () => {
    expect("INVERTER_IDLE_W" in require("@/constants/battery")).toBe(false);
    expect("INVERTER_EFFICIENCY" in require("@/constants/battery")).toBe(false);
  });

  test("load detection thresholds are zero-based", () => {
    expect(LOAD_ACTIVE_MIN_W).toBe(1);
    expect(LOAD_JUMP_MULTIPLIER).toBe(2);
    expect(LOAD_STABLE_WINDOW_MS).toBe(2_000);
    expect(LOAD_STABLE_TOLERANCE_W).toBe(1);
    expect(LOAD_STABLE_TOLERANCE_PCT).toBe(0.05);
    expect(LOAD_ZERO_HOLD_MS).toBe(2_000);
  });
});

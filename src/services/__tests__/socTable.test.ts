import {
  SOC_TABLE,
  SOC_TABLE_CAPACITY_WH,
  SOC_TABLE_RESERVE_SOC,
  SOC_TABLE_VOLTAGE_MAX,
  SOC_TABLE_VOLTAGE_MIN,
  applySocTableToBatteryState,
  dodFromSoc,
  dodStatusFromSoc,
  remainingWhFromSoc,
  socEstimateFromVoltage,
  socFromVoltage,
} from "@/services/socTable";

describe("user-provided 101-point rested-voltage SoC table", () => {
  test("has 101 contiguous 1% rows from 100 to 0", () => {
    expect(SOC_TABLE).toHaveLength(101);
    expect(SOC_TABLE[0]).toMatchObject({
      soc: 100,
      voltage: 12.6,
    });
    expect(SOC_TABLE[SOC_TABLE.length - 1]).toMatchObject({
      soc: 0,
      voltage: 9.0,
    });

    const socs = SOC_TABLE.map((point) => point.soc).sort(
      (a, b) => b - a,
    );
    expect(socs).toEqual(Array.from({ length: 101 }, (_, i) => 100 - i));

    for (let i = 0; i < SOC_TABLE.length - 1; i++) {
      expect(SOC_TABLE[i].soc - SOC_TABLE[i + 1].soc).toBe(1);
      expect(SOC_TABLE[i].voltage).toBeGreaterThan(
        SOC_TABLE[i + 1].voltage,
      );
    }
  });

  test("maps key voltages exactly", () => {
    expect(socFromVoltage(12.6)).toBe(100);
    expect(socFromVoltage(12.2)).toBe(80);
    expect(socFromVoltage(11.4)).toBe(50);
    expect(socFromVoltage(11.0)).toBe(30); // Low Warning
    expect(socFromVoltage(10.8)).toBe(20); // 80% DoD
    expect(socFromVoltage(10.5)).toBe(10); // Critical
    expect(socFromVoltage(9.0)).toBe(0);
  });

  test("clamps below/above table range", () => {
    expect(SOC_TABLE_VOLTAGE_MIN).toBe(9.0);
    expect(SOC_TABLE_VOLTAGE_MAX).toBe(12.6);
    expect(socFromVoltage(8.4)).toBe(0);
    expect(socFromVoltage(99)).toBe(100);
    expect(socFromVoltage(null)).toBeNull();
    expect(socFromVoltage(undefined)).toBeNull();
    expect(socFromVoltage(Number.NaN)).toBeNull();
    expect(socFromVoltage(Number.POSITIVE_INFINITY)).toBeNull();
  });

  test("linearly interpolates between 1% rows", () => {
    expect(socFromVoltage(12.59)).toBeCloseTo(99.5, 6); // 12.58-12.60 slope .02
    expect(socFromVoltage(12.21)).toBeCloseTo(80.5, 6); // 12.20-12.22 slope .02
    expect(socFromVoltage(11.41)).toBeCloseTo(50.5, 6); // 11.40-11.42 slope .014
    expect(socFromVoltage(10.99)).toBeCloseTo(29.5, 6); // 11.00-10.98 slope .02
    expect(socFromVoltage(10.81)).toBeCloseTo(20.5, 6); // 10.80-10.82 slope .02
    expect(socFromVoltage(10.515)).toBeCloseTo(10.5, 6); // 10.50-10.53 slope .03
  });

  test("DoD is complementary and 80% DoD begins at 20% SoC", () => {
    expect(SOC_TABLE_RESERVE_SOC).toBe(20);
    expect(dodFromSoc(100)).toBe(0);
    expect(dodFromSoc(80)).toBe(20);
    expect(dodFromSoc(20)).toBe(80);
    expect(dodFromSoc(0)).toBe(100);
    expect(dodStatusFromSoc(20)).toBe("Unsafe");
    expect(dodStatusFromSoc(21)).toBe("Safe");
    expect(dodStatusFromSoc(19)).toBe("Unsafe");
  });

  test("remaining Wh follows app 756 Wh capacity, not firmware 720 Wh table", () => {
    expect(SOC_TABLE_CAPACITY_WH).toBe(756);
    expect(remainingWhFromSoc(100)).toBe(756);
    expect(remainingWhFromSoc(80)).toBeCloseTo(604.8, 6);
    expect(remainingWhFromSoc(20)).toBeCloseTo(151.2, 6);
    expect(remainingWhFromSoc(10)).toBeCloseTo(75.6, 6);
    expect(remainingWhFromSoc(0)).toBe(0);
  });

  test("socEstimateFromVoltage returns mapping without claiming factory verification", () => {
    expect(socEstimateFromVoltage(10.8)).toEqual({
      soc: 20,
      dod: 80,
      remainingWh: 151.2,
      voltage: 10.8,
      dodStatus: "Unsafe",
      note: "Recommended Cutoff (80% DoD)",
    });

    expect(socEstimateFromVoltage(9.0)).toMatchObject({
      soc: 0,
      dod: 100,
      remainingWh: 0,
      dodStatus: "Unsafe",
      note: "Empty / Safe Cutoff (BMS cuts at 8.4V)",
    });
  });

  test("applies table to battery state for recommendation engine", () => {
    const out = applySocTableToBatteryState({
      soc: 42, // stale/upstream value is overridden by rested voltage table
      voltage: 10.8,
      remainingWh: 999,
      dod: "Safe",
      extra: "kept",
    });

    expect(out).toMatchObject({
      soc: 20,
      voltage: 10.8,
      remainingWh: 151.2,
      dod: "Unsafe",
      extra: "kept",
    });
  });
});

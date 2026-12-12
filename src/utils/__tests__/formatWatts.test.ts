import { formatWatts, formatWh, roundWatts } from "@/utils/formatWatts";

describe("formatWatts", () => {
  test("normalizes hardware float noise to max 2 decimals", () => {
    expect(roundWatts(10.29203203)).toBe(10.29);
    expect(roundWatts(55)).toBe(55);
    expect(roundWatts(23.4567)).toBe(23.46);
    expect(formatWatts(10.29203203)).toBe("10.29 W");
    expect(formatWatts(55)).toBe("55.00 W");
  });

  test("invalid and negative values fall back to 0.00 W", () => {
    expect(roundWatts(null)).toBe(0);
    expect(roundWatts(undefined)).toBe(0);
    expect(roundWatts(Number.NaN)).toBe(0);
    expect(roundWatts(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundWatts(-12)).toBe(0);
    expect(formatWatts(null)).toBe("0.00 W");
  });

  test("watt-hours use the Wh unit", () => {
    expect(formatWh(604.8)).toBe("604.80 Wh");
    expect(formatWh(151.2)).toBe("151.20 Wh");
    expect(formatWh(null)).toBe("0.00 Wh");
  });
});

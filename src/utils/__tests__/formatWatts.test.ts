import { formatWatts, formatWh, roundWatts } from "@/utils/formatWatts";

describe("formatWatts", () => {
  test("rounds hardware float noise to whole watts", () => {
    expect(roundWatts(23.000000000000000)).toBe(23);
    expect(roundWatts(23.4567)).toBe(23);
    expect(roundWatts(23.5)).toBe(24);
    expect(formatWatts(23.4567)).toBe("23 W");
    expect(formatWatts(23.000000000000000)).toBe("23 W");
  });

  test("invalid and negative values fall back to 0 W", () => {
    expect(roundWatts(null)).toBe(0);
    expect(roundWatts(undefined)).toBe(0);
    expect(roundWatts(Number.NaN)).toBe(0);
    expect(roundWatts(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundWatts(-12)).toBe(0);
    expect(formatWatts(null)).toBe("0 W");
  });

  test("watt-hours use the Wh unit", () => {
    expect(formatWh(604.8)).toBe("605 Wh");
    expect(formatWh(151.2)).toBe("151 Wh");
    expect(formatWh(null)).toBe("0 Wh");
  });
});

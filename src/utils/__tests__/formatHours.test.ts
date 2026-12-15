import { formatHours } from "@/utils/formatHours";

describe("formatHours", () => {
  test("formats shorter runtimes", () => {
    expect(formatHours(0)).toBe("0m");
    expect(formatHours(0.5)).toBe("30m");
    expect(formatHours(1)).toBe("1h");
    expect(formatHours(1.017)).toBe("1h 1m");
    expect(formatHours(1.99)).toBe("1h 59m");
    expect(formatHours(11.99)).toBe("11h 59m");
  });

  test("carries rounded minutes into hours", () => {
    expect(formatHours(1.999)).toBe("2h");
    expect(formatHours(1.99999)).toBe("2h");
    expect(formatHours(11.999)).toBe("12h");
  });

  test("no cap: real durations above 12h are shown as-is", () => {
    expect(formatHours(12)).toBe("12h");
    expect(formatHours(32.999)).toBe("33h");
    expect(formatHours(47.99)).toBe("47h 59m");
  });

  test("48h+ is shown in days, not mega-hours", () => {
    expect(formatHours(48)).toBe("2d");
    expect(formatHours(49.5)).toBe("2d 1h");
    expect(formatHours(99)).toBe("4d 3h");
    expect(formatHours(604.8)).toBe("25d 4h");
  });

  test("does not emit invalid durations", () => {
    expect(formatHours(-1)).toBe("0m");
    expect(formatHours(NaN)).toBe("0m");
    expect(formatHours(0.001)).toBe("0m");
  });
});

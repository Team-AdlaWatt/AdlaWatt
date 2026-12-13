import { buildWattAxis, niceCeil } from "@/services/chartMath";

describe("buildWattAxis", () => {
  test("54W peak uses a 10W step up to 60W", () => {
    expect(buildWattAxis(54)).toEqual({
      maxScale: 60,
      ticks: ["60", "50", "40", "30", "20", "10", "0"],
    });
  });

  test("empty/zero series falls back to 0..10W", () => {
    expect(buildWattAxis(0)).toEqual({
      maxScale: 10,
      ticks: ["10", "8", "6", "4", "2", "0"],
    });
  });

  test("120W peak uses a clean 20W step", () => {
    const axis = buildWattAxis(120);
    expect(axis.maxScale).toBe(120);
    expect(axis.ticks[0]).toBe("120");
    expect(axis.ticks[axis.ticks.length - 1]).toBe("0");
  });

  test("small peak still pads above the observed value", () => {
    const axis = buildWattAxis(3);
    expect(axis.maxScale).toBeGreaterThanOrEqual(3);
    expect(Number(axis.ticks[0])).toBe(axis.maxScale);
    expect(axis.ticks[axis.ticks.length - 1]).toBe("0");
  });

  // Peak-chart axis examples: ceil to a clean top per graph.
  test.each([
    [4.2, 5],
    [18, 20],
    [50.21, 60],
    [132, 150],
  ])("%sW rounds up to a %sW axis top", (peak, top) => {
    const axis = buildWattAxis(peak);
    expect(axis.maxScale).toBe(top);
    expect(Number(axis.ticks[0])).toBe(top);
    expect(axis.ticks[axis.ticks.length - 1]).toBe("0");
  });
});

describe("niceCeil", () => {
  test("keeps legacy nice-ceil behavior", () => {
    expect(niceCeil(54)).toBe(100);
    expect(niceCeil(0)).toBe(1);
  });
});

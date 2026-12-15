import { buildWattAxis, getScale, niceCeil } from "@/services/chartMath";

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

describe("getScale (peak chart vertical axis)", () => {
  test.each([
    [4.2, 5],
    [18, 20],
    [50.21, 60],
    [132, 150],
  ])("%sW rounds up to a %sW axis top", (peak, top) => {
    expect(getScale(peak).maxValue).toBe(top);
  });

  test("diagram scale: ~54W peak tops at 60W with 10W steps", () => {
    const scale = getScale(54);
    expect(scale.maxValue).toBe(60);
    expect(scale.stepValue).toBe(10);
    expect(scale.noOfSections).toBe(6);
    expect(scale.ticks).toEqual(["60", "50", "40", "30", "20", "10", "0"]);
  });

  test("no cliff past 150W: 151-180W tops at 180W, not 200W", () => {
    expect(getScale(150).maxValue).toBe(150);
    expect(getScale(151).maxValue).toBe(180);
    expect(getScale(160).maxValue).toBe(180);
    expect(getScale(180).maxValue).toBe(180);
    expect(getScale(181).maxValue).toBe(200);
    expect(getScale(200).maxValue).toBe(200);
    expect(getScale(201).maxValue).toBe(250);
  });

  test("top is always >= the peak and step x sections == top", () => {
    for (const peak of [0.4, 3, 7, 18, 33, 54, 90, 132, 151, 175, 220, 640, 1500]) {
      const scale = getScale(peak);
      expect(scale.maxValue).toBeGreaterThanOrEqual(peak);
      expect(scale.stepValue * scale.noOfSections).toBe(scale.maxValue);
      expect(Number(scale.ticks[0])).toBe(scale.maxValue);
      expect(scale.ticks[scale.ticks.length - 1]).toBe("0");
    }
  });

  test("empty/zero series falls back to a 0..10W axis", () => {
    expect(getScale(0)).toEqual({
      maxValue: 10,
      stepValue: 2,
      noOfSections: 5,
      ticks: ["10", "8", "6", "4", "2", "0"],
    });
  });
});

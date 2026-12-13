import {
  PEAK_POINT_SPACING,
  preparePeakChart,
  toPeakChartData,
} from "@/components/charts/PeakWattLineChart";

describe("PeakWattLineChart data mapping", () => {
  test("spacing is at least 70px so labels/points cannot overlap", () => {
    expect(PEAK_POINT_SPACING).toBeGreaterThanOrEqual(70);
  });

  test("null periods become gaps with no marker (line interpolates across), real 0 stays 0", () => {
    const data = toPeakChartData([
      { label: "Dec 11", value: 10 },
      { label: "Dec 12", value: null },
      { label: "Dec 13", value: 0 },
    ]);

    expect(data).toEqual([
      { value: 10, label: "Dec 11" },
      { value: undefined, label: "Dec 12", hideDataPoint: true },
      { value: 0, label: "Dec 13" },
    ]);
  });

  test("scale comes from this graph's own highest point (getScale)", () => {
    const prepared = preparePeakChart([
      { label: "Wk Dec 07", value: 50.21 },
      { label: "Wk Dec 14", value: null },
      { label: "Wk Dec 21", value: 41 },
    ]);

    expect(prepared.observedMax).toBe(50.21);
    expect(prepared.scale.maxValue).toBe(60);
    expect(prepared.scale.stepValue).toBe(10);
    expect(prepared.hasData).toBe(true);
  });

  test("a 132W peak tops the axis at 150W, never 200W", () => {
    const prepared = preparePeakChart([{ label: "Dec 2026", value: 132 }]);
    expect(prepared.scale.maxValue).toBe(150);
  });

  test("all-gap series reports no data on the fallback scale", () => {
    const prepared = preparePeakChart([{ label: "Dec 13", value: null }]);
    expect(prepared.hasData).toBe(false);
    expect(prepared.observedMax).toBe(0);
    expect(prepared.scale.maxValue).toBe(10);
  });
});

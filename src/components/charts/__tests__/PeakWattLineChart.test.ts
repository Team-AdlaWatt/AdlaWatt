import {
  PEAK_POINT_SPACING,
  toPeakChartData,
} from "@/components/charts/PeakWattLineChart";

describe("PeakWattLineChart data mapping", () => {
  test("spacing is at least 70px so labels/points cannot overlap", () => {
    expect(PEAK_POINT_SPACING).toBeGreaterThanOrEqual(70);
  });

  test("null periods become hidden gaps, real 0 stays 0", () => {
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
});

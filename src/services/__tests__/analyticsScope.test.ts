import {
  filterReportSectionsByScope,
  type AnalyticsReportData,
} from "@/services/analyticsService";

const createReportData = () =>
  ({
    frequency: "Daily",
    range: {
      start: new Date("2026-01-01T00:00:00.000Z"),
      end: new Date("2026-01-02T00:00:00.000Z"),
    },
    monitoringHistory: [],
    monitoringRows: [],
    periods: [],
    summary: {},
    kpis: [],
    sections: [
      {
        key: "solar",
        title: "SOLAR ENERGY",
        headers: ["Period"],
        rows: [["Day 1"]],
      },
      {
        key: "load",
        title: "LOAD ENERGY",
        headers: ["Period"],
        rows: [["Day 1"]],
      },
      {
        key: "activity",
        title: "BATTERY ACTIVITY",
        headers: ["Activity"],
        rows: [["Charging"]],
      },
      {
        key: "report",
        title: "GENERATE REPORT",
        headers: ["Field", "Value"],
        rows: [["Frequency", "Daily"]],
      },
    ],
    reportTitle: "AdlaWatt Analytics Report",
    reportSubtitle: "Daily report",
  }) as unknown as AnalyticsReportData;

describe("filterReportSectionsByScope", () => {
  it("returns the original report for all scope", () => {
    const reportData = createReportData();

    expect(
      filterReportSectionsByScope(reportData, "all"),
    ).toBe(reportData);
  });

  it("keeps only the requested section", () => {
    const result = filterReportSectionsByScope(
      createReportData(),
      "load",
    );

    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].key).toBe("load");
    expect(result.reportTitle).toBe("LOAD ENERGY Report");
    expect(result.reportSubtitle).toContain(
      "load energy report",
    );
  });

  it("returns no sections when the scope is missing", () => {
    const reportData = createReportData();
    reportData.sections = [];

    const result = filterReportSectionsByScope(
      reportData,
      "activity",
    );

    expect(result.sections).toEqual([]);
  });
});

import { getSystemFlowMetrics } from "@/services/systemFlow";

describe("getSystemFlowMetrics", () => {
  it("returns zeroed metrics when the device is offline", () => {
    const result = getSystemFlowMetrics({
      soc: 82,
      loadW: 40,
      solarW: 120,
      usableWh: 495,
      energyStatus: "waiting",
      online: false,
    });

    expect(result).toEqual({
      online: false,
      safeMaxW: 0,
      headroomW: 0,
      advisoryW: 0,
      cutoff: false,
      warning: false,
    });
  });

  it("locks headroom at the 20 percent reserve", () => {
    const result = getSystemFlowMetrics({
      soc: 20,
      loadW: 0,
      solarW: 0,
      usableWh: 0,
      energyStatus: "critical",
      online: true,
    });

    expect(result.cutoff).toBe(true);
    expect(result.headroomW).toBe(0);
    expect(result.advisoryW).toBe(0);
  });

  it("uses the SoC-scaled watt cap for headroom", () => {
    const result = getSystemFlowMetrics({
      soc: 82,
      loadW: 8,
      solarW: 140,
      usableWh: 495,
      energyStatus: "normal",
      online: true,
    });

    expect(result.safeMaxW).toBe(492);
    expect(result.headroomW).toBe(484);
    expect(result.warning).toBe(false);
    expect(result.advisoryW).toBeLessThanOrEqual(
      result.headroomW,
    );
  });

  it("extends the advisory window during low-battery warning", () => {
    const normal = getSystemFlowMetrics({
      soc: 55,
      loadW: 30,
      solarW: 20,
      usableWh: 264,
      energyStatus: "normal",
      online: true,
    });

    const warning = getSystemFlowMetrics({
      soc: 35,
      loadW: 30,
      solarW: 20,
      usableWh: 113,
      energyStatus: "warning",
      online: true,
    });

    expect(normal.warning).toBe(false);
    expect(warning.warning).toBe(true);
    expect(warning.advisoryW).toBeLessThan(
      normal.advisoryW,
    );
  });
});

import {
  deriveSystemAdvisories,
  type SystemFlowMetrics,
} from "@/services/systemFlow";

const createMetrics = (
  overrides: Partial<SystemFlowMetrics> = {},
): SystemFlowMetrics => ({
  online: true,
  safeMaxW: 500,
  headroomW: 400,
  advisoryW: 250,
  cutoff: false,
  warning: false,
  ...overrides,
});

const createInput = (
  overrides: Partial<
    Parameters<typeof deriveSystemAdvisories>[0]
  > = {},
) => ({
  metrics: createMetrics(),
  soc: 60,
  loadW: 40,
  selectedLoadW: 40,
  usableWh: 300,
  unlistedLoadDetected: false,
  ...overrides,
});

describe("deriveSystemAdvisories", () => {
  it("returns no advisories when telemetry is offline", () => {
    const result = deriveSystemAdvisories(
      createInput({
        metrics: createMetrics({ online: false }),
      }),
    );

    expect(result).toEqual([]);
  });

  it("prioritizes protected cutoff over other advisories", () => {
    const result = deriveSystemAdvisories(
      createInput({
        metrics: createMetrics({
          cutoff: true,
          headroomW: 0,
        }),
        loadW: 900,
        unlistedLoadDetected: true,
      }),
    );

    expect(result[0].key).toBe("cutoff");
    expect(result[0].severity).toBe("critical");
    expect(
      result.some(
        (advisory) =>
          advisory.key === "unlistedLoad",
      ),
    ).toBe(false);
    expect(
      result.some(
        (advisory) => advisory.key === "headroom",
      ),
    ).toBe(false);
  });

  it("uses the measured delta for unlisted load guidance", () => {
    const result = deriveSystemAdvisories(
      createInput({
        loadW: 65,
        selectedLoadW: 40,
        unlistedLoadDetected: true,
      }),
    );

    const advisory = result.find(
      (item) => item.key === "unlistedLoad",
    );

    expect(advisory).toMatchObject({
      severity: "warning",
      action: "reviewElectronics",
      params: { watts: 25 },
    });
  });

  it("warns when live load consumes all headroom", () => {
    const result = deriveSystemAdvisories(
      createInput({
        metrics: createMetrics({ headroomW: 0 }),
        loadW: 500,
        selectedLoadW: 500,
      }),
    );

    expect(
      result.find(
        (advisory) => advisory.key === "headroom",
      )?.params,
    ).toEqual({ watts: 500 });
  });

  it("keeps inverter guidance estimate-only", () => {
    const result = deriveSystemAdvisories(
      createInput(),
    );

    expect(
      result.find(
        (advisory) =>
          advisory.key === "inverterGuidance",
      ),
    ).toMatchObject({
      severity: "info",
      action: null,
      titleKey:
        "systemAdvisory.inverterGuidance.title",
    });
  });
});

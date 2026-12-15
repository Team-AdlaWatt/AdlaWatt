import React from "react";

import { act, create } from "react-test-renderer";

import {
  CriticalWarningProvider,
  useCriticalWarning,
} from "@/context/CriticalWarningContext";
import { useMonitoringContext } from "@/context/MonitoringContext";

jest.mock("@/context/MonitoringContext", () => ({
  useMonitoringContext: jest.fn(),
}));

jest.mock("@/services/batteryEnergy", () => ({
  ENERGY_CUTOFF_SOC: 20,
  ENERGY_RECOVERY_SOC: 21,
}));

const mockUseMonitoringContext =
  useMonitoringContext as jest.Mock;

function Probe({
  onActive,
}: {
  onActive: (active: boolean) => void;
}) {
  onActive(useCriticalWarning().active);
  return null;
}

function monitoringAt(
  soc: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    monitoring: {
      battery_level: soc,
      voltage: 12.6,
      watt_hours: 300,
      current_load: 50,
      dod_status: "Safe",
      ...overrides,
    },
    deviceOnline: true,
    dbReadingFresh: true,
  };
}

describe("CriticalWarningProvider (percentage-only unplug panel)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function renderProvider() {
    let active = false;
    let tree: ReturnType<typeof create> | null = null;
    const element = () =>
      React.createElement(
        CriticalWarningProvider,
        null,
        React.createElement(Probe, {
          onActive: (value) => {
            active = value;
          },
        }),
      );
    act(() => {
      tree = create(element());
    });
    return { element, isActive: () => active, tree: () => tree };
  }

  test("active at or below 20%, inactive above 20%", () => {
    mockUseMonitoringContext.mockReturnValue(monitoringAt(20));
    const at20 = renderProvider();
    expect(at20.isActive()).toBe(true);
    act(() => { at20.tree()?.unmount(); });

    mockUseMonitoringContext.mockReturnValue(monitoringAt(21));
    const at21 = renderProvider();
    expect(at21.isActive()).toBe(false);
    act(() => { at21.tree()?.unmount(); });

    mockUseMonitoringContext.mockReturnValue(monitoringAt(100));
    const at100 = renderProvider();
    expect(at100.isActive()).toBe(false);
    act(() => { at100.tree()?.unmount(); });
  });

  test("unsafe voltage/DoD alone do not activate the panel at high SoC", () => {
    mockUseMonitoringContext.mockReturnValue(
      monitoringAt(80, { voltage: 9.0, dod_status: "Unsafe" }),
    );
    const harness = renderProvider();
    expect(harness.isActive()).toBe(false);
    act(() => { harness.tree()?.unmount(); });
  });

  test("clears immediately when SoC rises above 20%, even under load", () => {
    mockUseMonitoringContext.mockReturnValue(
      monitoringAt(10, { current_load: 200 }),
    );
    const harness = renderProvider();
    expect(harness.isActive()).toBe(true);

    mockUseMonitoringContext.mockReturnValue(
      monitoringAt(50, { current_load: 200 }),
    );
    act(() => {
      harness.tree()?.update(harness.element());
    });
    expect(harness.isActive()).toBe(false);
    act(() => { harness.tree()?.unmount(); });
  });

  test("clears an active critical warning when the DB row becomes stale", () => {
    mockUseMonitoringContext.mockReturnValue(monitoringAt(10));
    const harness = renderProvider();
    expect(harness.isActive()).toBe(true);

    mockUseMonitoringContext.mockReturnValue({
      ...monitoringAt(10),
      dbReadingFresh: false,
    });
    act(() => {
      harness.tree()?.update(harness.element());
    });
    expect(harness.isActive()).toBe(false);
    act(() => { harness.tree()?.unmount(); });
  });
});

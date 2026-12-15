import React from "react";
import renderer, { act } from "react-test-renderer";

import AcLoadCard from "@/components/dashboard/AcLoadCard";
import BatteryStatusCard from "@/components/dashboard/BatteryStatusCard";
import DeviceOfflineCard from "@/components/dashboard/DeviceOfflineCard";
import PowerHeadroomCard from "@/components/dashboard/PowerHeadroomCard";
import PvCard from "@/components/dashboard/PvCard";
import type { MonitoringData } from "@/services/monitoringSchema";
import type { SystemFlowMetrics } from "@/services/systemFlow";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("@/components/ui/AppText", () => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => {
      const { children, ...rest } = props;
      return ReactModule.createElement(Text, rest, children as any);
    },
  };
});

const dashboard = {
  cardBorder: "#0B7A4B",
  cardBorderPv: "#D97706",
  cardBorderLoad: "#EA580C",
  cardBorderCutoff: "#DC2626",
  highlightRing: "#E5B80B",
  pvIconBg: "#FEF3C7",
  pvIcon: "#D97706",
  pvIconCore: "#FBBF24",
  pvPillBg: "#FEF3C7",
  pvPillText: "#92400E",
  pvTempBg: "#FFFBEB",
  pvTempBorder: "#FDE68A",
  pvTempText: "#78350F",
  pvHighlightPillBg: "#FEF3C7",
  pvHighlightPillText: "#854D0E",
  batIconBg: "#DCFCE7",
  batIconBgCutoff: "#FEE2E2",
  batPillBg: "#DCFCE7",
  batPillText: "#166534",
  batPillBgCutoff: "#FEE2E2",
  batPillTextCutoff: "#991B1B",
  batPillBgOffline: "#E5E7EB",
  batPillTextOffline: "#4B5563",
  batBarTrack: "#E5DFC8",
  batTempBg: "#F0FDF4",
  batTempBorder: "#BBF7D0",
  batTempLabel: "#166534",
  batTempText: "#14532D",
  batHighlightPillBg: "#DCFCE7",
  batHighlightPillText: "#166534",
  loadIconBg: "#FFEDD5",
  loadIcon: "#EA580C",
  loadIconFill: "#FDBA74",
  loadPillBg: "#FAF8F0",
  loadPillBorder: "#D5CCA8",
  loadPillText: "#525D55",
  loadFooterBg: "#FAF8F0",
  loadFooterBorder: "#E5DFC8",
  loadHighlightPillBg: "#FFEDD5",
  loadHighlightPillText: "#9A3412",
  headroomBg: "#E6F4EA",
  headroomBorder: "#0B7A4B",
  headroomTitle: "#0B7A4B",
  headroomSubline: "#375A44",
  headroomBtnBg: "#0B7A4B",
  headroomBtnText: "#FFFFFF",
  gridBorder: "#EFE9D2",
  offlineBg: "#F3EFE0",
  offlineBorder: "#9A7B2C",
  offlineText: "#5C430D",
  offlineDot: "#DC2626",
  metricLabel: "#636E66",
  batOffline: "#9CA3AF",
  batGood: "#0B7A4B",
  batWarn: "#D97706",
  batCutoff: "#DC2626",
  flowOff: "#CBD5E1",
};

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    text: "#1C1B1F",
    textSecondary: "#747775",
    surface: "#FFFFFF",
    border: "#D8D2C2",
    dashboard,
  }),
}));

const makeMonitoring = (overrides: Partial<MonitoringData> = {}): MonitoringData => ({
  battery_level: 55,
  battery_status: "Discharging",
  time_remaining: "2h",
  voltage: 12.6,
  watt_hours: 300,
  current_load: 80,
  device_status: "Online",
  solar_input: 120,
  solar_status: "Moderate",
  solar_timer: null,
  solar_voltage: 18.4,
  solar_current: 6.52,
  total_energy: 123.4,
  cumulative_energy_input_wh: 139.8,
  dod_status: "Safe",
  solar_temperature: 42.5,
  solar_temperature_status: "Nominal",
  interior_temp: 31.2,
  interior_temp_status: "Nominal",
  ac_voltage: null,
  ac_current: null,
  last_seen: new Date().toISOString(),
  heartbeat_expires_at: new Date(Date.now() + 60000).toISOString(),
  ...overrides,
});

const makeMetrics = (overrides: Partial<SystemFlowMetrics> = {}): SystemFlowMetrics => ({
  online: true,
  safeMaxW: 500,
  headroomW: 420,
  advisoryW: 300,
  cutoff: false,
  warning: false,
  ...overrides,
});

function textOf(node: renderer.ReactTestRenderer) {
  return JSON.stringify(node.toJSON());
}

describe("Dashboard prototype cards", () => {
  it("PvCard renders actual solar temperature status + total solar yield", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PvCard
          monitoring={makeMonitoring({
            solar_temperature: 55,
            solar_temperature_status: "Critical (rapid rise)",
            cumulative_energy_input_wh: 139.8,
          })}
          online
          highlighted
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("PV Input (Solar)");
    expect(out).toContain("120.0");
    expect(out).toContain(" W ");
    expect(out).toContain("live rate");
    expect(out).toContain("18.4 V");
    expect(out).toContain("6.52 A");
    expect(out).toContain("Solar Yield");
    expect(out).toContain("139.80 Wh");
    expect(out).toContain("55.0 °C • Critical (rapid rise)");
    expect(out).not.toContain("Solar Timer");
    expect(out).not.toContain("(Warm)");
    expect(out).not.toContain("(Optimal)");
    expect(out).toContain("Highlighted");
  });

  it("PvCard + BatteryStatusCard render explicit zeros + empty readings, not invented values", async () => {
    let pv!: renderer.ReactTestRenderer;
    let battery!: renderer.ReactTestRenderer;
    await act(async () => {
      pv = renderer.create(
        <PvCard
          monitoring={makeMonitoring({
            solar_input: 0,
            solar_voltage: 0,
            solar_current: 0,
            solar_temperature: 0,
            cumulative_energy_input_wh: 0,
          })}
          online
        />,
      );
      battery = renderer.create(
        <BatteryStatusCard
          monitoring={makeMonitoring({
            battery_level: 0,
            voltage: 0,
            interior_temp: 0,
            time_remaining: "0h 00m",
          })}
          online
        />,
      );
    });
    const pvOutput = textOf(pv);
    const batteryOutput = textOf(battery);
    expect(pvOutput).toContain("0.0 °C");
    expect(pvOutput).toContain("0.00 Wh");
    expect(pvOutput).toContain("0.0 V");
    expect(pvOutput).toContain("0.00 A");
    expect(batteryOutput).toContain("0.0 °C");
    expect(batteryOutput).toContain("0h 00m");
    expect(batteryOutput).toContain("0%");
    expect(batteryOutput).toContain("0.0 V");
  });

  it("PvCard renders sensor-fault status without inventing temperature", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PvCard
          monitoring={makeMonitoring({
            solar_temperature: null,
            solar_temperature_status:
              "Critical (sensor fault)",
          })}
          online
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("- • Critical");
    expect(out).not.toContain("55.0 °C");
    expect(out).not.toContain("(Optimal)");
  });

  it("PvCard renders offline/missing as -", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<PvCard monitoring={null} online={false} />);
    });
    const out = textOf(tree);
    expect(out).toContain("PV Input (Solar)");
    expect(out).toContain("-");
    expect(out).toContain("Solar Yield");
    expect(out).not.toContain("Solar Timer");
    expect(out).not.toContain("—");
  });

  it("PvCard clears last-known readings while offline or stale and restores current data when online", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PvCard
          monitoring={makeMonitoring({
            cumulative_energy_input_wh: 139.8,
          })}
          online
        />,
      );
    });
    expect(textOf(tree)).toContain("120.0");
    expect(textOf(tree)).toContain("18.4 V");
    expect(textOf(tree)).toContain("6.52 A");
    expect(textOf(tree)).toContain("42.5 °C");
    expect(textOf(tree)).toContain("139.80 Wh");

    await act(async () => {
      tree.update(
        <PvCard
          monitoring={makeMonitoring({
            cumulative_energy_input_wh: 139.8,
          })}
          online={false}
        />,
      );
    });
    const out = textOf(tree);
    expect(out).not.toContain("120.0");
    expect(out).not.toContain("18.4 V");
    expect(out).not.toContain("6.52 A");
    expect(out).not.toContain("42.5 °C");
    expect(out).not.toContain("139.80 Wh");
    expect(out).not.toContain("Last known; offline");
    expect(out).not.toContain("—");
    expect(out).toContain("-");
    expect(out).not.toContain("- W");
    expect(out).not.toContain("- V");
    expect(out).not.toContain("- A");
    expect(out).not.toContain("- • -");

    await act(async () => {
      tree.update(
        <PvCard
          monitoring={makeMonitoring({ solar_input: 88 })}
          online
        />,
      );
    });
    expect(textOf(tree)).toContain("88.0");
    expect(textOf(tree)).not.toContain("120.0");
  });

  it("BatteryStatusCard renders time_remaining + actual interior temperature status", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BatteryStatusCard
          monitoring={makeMonitoring({
            time_remaining: "3h 15m",
            interior_temp: 31.2,
            interior_temp_status: "Elevated",
          })}
          online
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("Time Remaining");
    expect(out).toContain("3h 15m");
    expect(out).toContain("31.2 °C • Elevated");
    expect(out).toContain("Inside Box (DHT22)");
    expect(out).not.toContain("—% RH");
  });

  it("BatteryStatusCard clears last-known readings while offline and restores current data when online", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BatteryStatusCard monitoring={makeMonitoring()} online usableWh={300} />,
      );
    });
    const onlineOut = textOf(tree);
    expect(onlineOut).toContain("55%");
    expect(onlineOut).toContain("300 Wh usable");
    expect(onlineOut).toContain("12.6 V");
    expect(onlineOut).toContain("31.2 °C • Nominal");
    expect(onlineOut).toContain("2h");

    await act(async () => {
      tree.update(
        <BatteryStatusCard monitoring={makeMonitoring()} online={false} usableWh={300} />,
      );
    });
    const out = textOf(tree);
    expect(out).not.toContain("55%");
    expect(out).not.toContain("300 Wh usable");
    expect(out).not.toContain("12.6 V");
    expect(out).not.toContain("31.2 °C • Nominal");
    expect(out).not.toContain("2h");
    expect(out).not.toContain("Last known; offline");
    expect(out).not.toContain("—");
    expect(out).toContain("-");
    expect(out).not.toContain("- • -");
    expect(out).not.toContain(" • -");

    await act(async () => {
      tree.update(
        <BatteryStatusCard
          monitoring={makeMonitoring({ battery_level: 66 })}
          online
          usableWh={300}
        />,
      );
    });
    expect(textOf(tree)).toContain("66%");
    expect(textOf(tree)).not.toContain("55%");
  });

  it("AcLoadCard clears last-known readings while offline and restores current data when online", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <AcLoadCard monitoring={makeMonitoring()} online usableWh={300} />,
      );
    });
    expect(textOf(tree)).toContain("80");
    expect(textOf(tree)).toContain("123.4 Wh");

    await act(async () => {
      tree.update(
        <AcLoadCard monitoring={makeMonitoring()} online={false} usableWh={300} />,
      );
    });
    const out = textOf(tree);
    expect(out).not.toContain('"children":["80"]');
    expect(out).not.toContain("123.4 Wh");
    expect(out).not.toContain("Last known");
    expect(out).not.toContain("Last known; offline");
    expect(out).not.toContain("Last Used");
    expect(out).not.toContain("220 V");
    expect(out).not.toContain("0.36 A");
    expect(out).not.toContain("—");
    expect(out).toContain("-");

    await act(async () => {
      tree.update(
        <AcLoadCard
          monitoring={makeMonitoring({ current_load: 99, total_energy: 321 })}
          online
          usableWh={300}
        />,
      );
    });
    const restored = textOf(tree);
    expect(restored).toContain("99");
    expect(restored).toContain("321.0 Wh");
    expect(restored).not.toContain("123.4 Wh");
  });

  it("BatteryStatusCard renders cutoff and Charge Needed", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BatteryStatusCard
          monitoring={makeMonitoring({ battery_level: 18, battery_status: "Discharging", interior_temp: 30 })}
          online
          usableWh={50}
          cutoff
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("Battery Bank");
    expect(out).toContain("18%");
    expect(out).toContain("50 Wh usable");
    expect(out).toContain("Charge Needed");
    expect(out).toContain("151.2");
    expect(out).toContain(" Wh");
    expect(out).toContain("2h");
  });

  it("BatteryStatusCard maps battery_status to labels", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <BatteryStatusCard monitoring={makeMonitoring({ battery_status: "Idle" })} online />,
      );
    });
    expect(textOf(tree)).toContain("Standby");
  });

  it("AcLoadCard renders estHoursLeft, Consumed, footer and View(n)", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <AcLoadCard
          monitoring={makeMonitoring({ current_load: 80, solar_input: 0, total_energy: 123.4 })}
          online
          usableWh={400}
          electronicsCount={3}
          onView={() => {}}
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("AC Load Output");
    expect(out).toContain("80");
    expect(out).toContain("5h left");
    expect(out).toContain("AC Voltage");
    expect(out).toContain("Load Current");
    // Derived from battery + 80 W load, no solar: sag 0.4 V.
    expect(out).toContain("219.6 V");
    expect(out).toContain("0.36 A");
    expect(out).toContain("Consumed");
    expect(out).toContain("123.4 Wh");
    expect(out).toContain("Devices:");
    expect(out).toContain("View (");
    expect(out).toContain("3");
    expect(out).toContain(")");
  });

  it("AcLoadCard shows derived AC voltage/current and clears them offline", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <AcLoadCard
          monitoring={makeMonitoring({ ac_voltage: 229.5, ac_current: 0.48 })}
          online
          usableWh={400}
        />,
      );
    });
    // Derived from battery + measured load + solar adjustment:
    // 80 W load covered by 120 W solar at 12.6 V ⇒ no sag.
    // The ac_voltage/ac_current columns are ignored.
    expect(textOf(tree)).toContain("220.0 V");
    expect(textOf(tree)).toContain("0.36 A");
    expect(textOf(tree)).not.toContain("229.5 V");
    expect(textOf(tree)).not.toContain("0.48 A");

    await act(async () => {
      tree.update(
        <AcLoadCard
          monitoring={makeMonitoring({ ac_voltage: 229.5, ac_current: 0.48 })}
          online={false}
          usableWh={400}
        />,
      );
    });
    const out = textOf(tree);
    expect(out).not.toContain("220.0 V");
    expect(out).not.toContain("229.5 V");
    expect(out).not.toContain("0.48 A");
    expect(out).not.toContain("0.36 A");
  });

  it("AcLoadCard shows '-' for AC values when there is no AC load output", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <AcLoadCard
          monitoring={makeMonitoring({ current_load: 0, solar_input: 0 })}
          online
          usableWh={400}
          electronicsCount={0}
          electronicsWatts={0}
        />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("AC Voltage");
    expect(out).toContain("Load Current");
    expect(out).not.toContain("220.0 V");
    expect(out).not.toContain("0.00 A");
  });

  it("AcLoadCard derives from registered electronics watts and solar adjusts voltage", async () => {
    let nightTree!: renderer.ReactTestRenderer;
    let sunnyTree!: renderer.ReactTestRenderer;
    await act(async () => {
      nightTree = renderer.create(
        <AcLoadCard
          monitoring={makeMonitoring({
            current_load: null,
            solar_input: 0,
            voltage: 11.4,
          })}
          online
          usableWh={400}
          electronicsCount={2}
          electronicsWatts={220}
        />,
      );
      sunnyTree = renderer.create(
        <AcLoadCard
          monitoring={makeMonitoring({
            current_load: null,
            solar_input: 300,
            voltage: 11.4,
          })}
          online
          usableWh={400}
          electronicsCount={2}
          electronicsWatts={220}
        />,
      );
    });
    // Night: sag 2.4 (droop) + 1.1 (drain) = 3.5 V.
    expect(textOf(nightTree)).toContain("216.5 V");
    // Solar covers the load: drain sag gone, voltage higher.
    expect(textOf(sunnyTree)).toContain("217.6 V");
  });

  it("AcLoadCard renders Locked (Charge) / No load / Charging!", async () => {
    const cases = [
      { props: { cutoff: true, usableWh: 0, monitoring: makeMonitoring({ current_load: 10 }) }, expect: "Locked (Charge)" },
      { props: { cutoff: false, usableWh: 100, monitoring: makeMonitoring({ current_load: 0, solar_input: 0 }) }, expect: "No load" },
      { props: { cutoff: false, usableWh: 100, monitoring: makeMonitoring({ current_load: 50, solar_input: 100 }) }, expect: "Charging!" },
    ];
    for (const c of cases) {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<AcLoadCard online {...c.props} />);
      });
      expect(textOf(tree)).toContain(c.expect);
    }
  });

  it("PowerHeadroomCard renders prototype strings and Guide →", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PowerHeadroomCard metrics={makeMetrics()} detail="Forecast: Cloudy" onPress={() => {}} />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("STRICT POWER HEADROOM");
    expect(out).toContain("Max safe add: 420 W (Advisory: ≤300 W)");
    expect(out).toContain("Forecast: Cloudy");
    expect(out).toContain("Guide →");
  });

  it("PowerHeadroomCard renders cutoff and offline", async () => {
    let cutoffTree!: renderer.ReactTestRenderer;
    let offlineTree!: renderer.ReactTestRenderer;
    await act(async () => {
      cutoffTree = renderer.create(<PowerHeadroomCard metrics={makeMetrics({ cutoff: true, headroomW: 0, advisoryW: 0 })} />);
      offlineTree = renderer.create(<PowerHeadroomCard metrics={makeMetrics({ online: false })} />);
    });
    expect(textOf(cutoffTree)).toContain("0 W available — Recharge battery first!");
    expect(textOf(offlineTree)).toContain("Device offline");
  });

  it("DeviceOfflineCard renders title, subtitle, rightLabel", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DeviceOfflineCard title="🔴 Device Offline — Paused" subtitle="Last seen unavailable." rightLabel="5m ago" />,
      );
    });
    const out = textOf(tree);
    expect(out).toContain("🔴 Device Offline — Paused");
    expect(out).toContain("Last seen unavailable.");
    expect(out).toContain("5m ago");
  });
});

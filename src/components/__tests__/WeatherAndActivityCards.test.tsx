import React from "react";
import renderer, { act } from "react-test-renderer";

import ActivityLogCard from "@/components/ActivityLogCard";
import WeatherCard from "@/components/dashboard/WeatherCard";
import type { ForecastResult } from "@/services/forecast";

jest.mock("@expo/vector-icons", () => {
  const actual = jest.requireActual<typeof import("@expo/vector-icons")>(
    "@expo/vector-icons",
  );
  const MockIonicons = Object.assign(
    (props: Record<string, unknown>) =>
      jest
        .requireActual<typeof import("react")>("react")
        .createElement("Ionicons", props),
    { glyphMap: actual.Ionicons.glyphMap },
  );
  return { Ionicons: MockIonicons };
});

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts?.label ? `${key}:${String(opts.label)}` : key,
  }),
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

jest.mock("@/hooks/useAppColors", () => {
  const { Colors } = jest.requireActual<typeof import("@/constants/colors")>(
    "@/constants/colors",
  );
  return {
    useAppColors: () => Colors.light,
  };
});

const makeForecast = (): ForecastResult => ({
  cityName: "Manolo Fortich",
  bestSunDay: "2026-12-04",
  fetchedAt: new Date("2026-12-03T08:00:00.000Z").toISOString(),
  upcoming: [
    {
      date: "2026-12-04",
      weekday: "Fri",
      dateLabel: "Dec 4",
      tempMin: 22,
      tempMax: 33,
      feelsLikeMax: 37,
      peakDescription: "clear sky",
      peakIcon: "sunny-outline",
      peakSeverity: "clear",
      popMax: 0.05,
      solarOutlook: "High",
      tempFlag: "hot",
    },
    {
      date: "2026-12-05",
      weekday: "Sat",
      dateLabel: "Dec 5",
      tempMin: 18,
      tempMax: 24,
      feelsLikeMax: 23,
      peakDescription: "light rain",
      peakIcon: "rainy-outline",
      peakSeverity: "light",
      peakSubtext: "Not confirmed nearby",
      popMax: 0.7,
      solarOutlook: "Low",
      tempFlag: "cold",
    },
  ],
});

function serialize(tree: renderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

describe("WeatherCard and compact ActivityLogCard UI", () => {
  it("WeatherCard preserves all details and uses PV/Battery card icon & pill sizing", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <WeatherCard
          loading={false}
          weather={{
            city: "Damilag, Manolo Fortich, Bukidnon",
            temperature: 31,
            feelsLike: 34,
            humidity: 78,
            description: "few clouds",
            mainGroup: "Clouds",
            outsideScope: true,
            observedAt: Date.now() - 2 * 60 * 60 * 1000,
          }}
          forecast={makeForecast()}
          onRefreshToday={() => {}}
        />,
      );
    });

    const out = serialize(tree);
    expect(out).toContain("Weather Monitoring");
    expect(out).toContain("31°C");
    expect(out).toContain("Feels like 34°C · Humidity 78%");
    expect(out).toContain("few clouds");
    expect(out).toContain("Next 4 days prediction");
    expect(out).toContain("Fri");
    expect(out).toContain("Dec 4");
    expect(out).toContain("33°C");
    expect(out).toContain(" / Feels 37°C");
    expect(out).toContain("High");
    expect(out).not.toContain("HOT");
    expect(out).toContain("Not confirmed nearby");
    expect(out).not.toContain("COLD");
    expect(out).toContain("Damilag, Manolo Fortich, Bukidnon");
    expect(out).toContain("Offline — last update");
    expect(out).toContain("Outside the known Bukidnon coverage area");

    // Replicated PV/Battery sizing: 22px icons & 999 pill radius
    const icons = tree.root.findAll((n) => (n.type as unknown) === "Ionicons");
    const has22 = icons.some((i) => i.props.size === 22);
    expect(has22).toBe(true);
    expect(out).toContain('"borderRadius":999');
  });

  it("WeatherCard keeps rendered data while loading or refreshing and preserves retained forecast on error", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <WeatherCard
          loading={true}
          weather={{
            city: "Damilag, Manolo Fortich, Bukidnon",
            temperature: 31,
            description: "few clouds",
            outsideScope: false,
          }}
          forecast={makeForecast()}
          forecastLoading={true}
          forecastError="Temporary forecast error"
          onRefreshToday={() => {}}
          todayRefreshing={true}
        />,
      );
    });

    const out = serialize(tree);
    expect(out).toContain("Today");
    expect(out).toContain("31°C");
    expect(out).toContain("few clouds");
    expect(out).toContain("Next 4 days prediction");
    expect(out).toContain("Fri");
    expect(out).toContain("33°C");
    expect(out).toContain("Damilag, Manolo Fortich, Bukidnon");
    expect(out).not.toContain("…");
    expect(out).not.toContain("Temporary forecast error");
  });

  it("WeatherCard renders location error recovery actions", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <WeatherCard
          loading={false}
          weather={null}
          weatherError={{
            code: "permission_denied",
            message: "Location permission is required.",
          }}
          onRefreshToday={() => {}}
        />,
      );
    });

    const out = serialize(tree);
    expect(out).toContain("Location needed");
    expect(out).toContain("Location permission is required.");
    expect(out).toContain("Open Settings");
    expect(out).toContain("Try again");
  });

  it("ActivityLogCard compact mode preserves content and adjusts icon/font sizes", async () => {
    let compactTree!: renderer.ReactTestRenderer;
    let defaultTree!: renderer.ReactTestRenderer;

    const item = {
      id: "act-1",
      type: "warning" as const,
      title: "High Load Detected",
      details: "Current load exceeded advisory threshold.",
      date: "Dec 03, 2026",
      time: "05:00 PM",
    };

    await act(async () => {
      compactTree = renderer.create(<ActivityLogCard item={item} compact />);
      defaultTree = renderer.create(<ActivityLogCard item={item} />);
    });

    const compactOut = serialize(compactTree);
    expect(compactOut).toContain("High Load Detected");
    expect(compactOut).toContain("Current load exceeded advisory threshold.");
    expect(compactOut).toContain("Dec 03, 2026");
    expect(compactOut).toContain("05:00 PM");

    const compactIcon = compactTree.root.find((n) => (n.type as unknown) === "Ionicons");
    const defaultIcon = defaultTree.root.find((n) => (n.type as unknown) === "Ionicons");
    expect(compactIcon.props.size).toBe(22);
    expect(defaultIcon.props.size).toBe(24);
  });
});

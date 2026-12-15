import React from "react";
import renderer, { act } from "react-test-renderer";

import ElectronicsScreen from "@/app/dashboard/electronics";
import { fetchSelectedElectronics } from "@/services/electronicsService";

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

jest.mock("@/components/layout/Navbar", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/layout/ScreenContainer2", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/layout/ScreenHeaderCard", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/PullRefreshScroll", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/ui/Copyright", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/ui/AppText", () => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: ({ children, ...rest }: { children?: React.ReactNode }) =>
      ReactModule.createElement(Text, rest, children),
  };
});

jest.mock("@/hooks/useScrollToTopController", () => ({
  useScrollToTopController: () => ({ reportScroll: jest.fn() }),
}));
jest.mock("@/hooks/useTableRealtimeRefresh", () => ({
  useTableRealtimeRefresh: jest.fn(),
}));
jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    primary: "#0B7A4B",
    text: "#111111",
    textSecondary: "#444444",
    background: "#FFFFFF",
    surface: "#FFFFFF",
    error: "#DC2626",
    onPrimary: "#FFFFFF",
    headerBackground: "#FFFFFF",
    headerContent: "#111111",
    overlay: "rgba(0,0,0,0.4)",
    secondary: "#EEEEEE",
    elevated: "#FFFFFF",
    selectedWash: "#F3F4F6",
    cardBorder: "#E5E7EB",
    warning: "#D97706",
    dashboard: { gridBorder: "#E5E7EB" },
  }),
}));
jest.mock("@/constants/sizing", () => ({ useScreenPadding: () => 0 }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock("@/services/recommendationSelection", () => ({
  evaluateSelection: () => ({ verdict: "advisable" }),
}));
jest.mock("@/services/systemFlow", () => ({
  getSystemFlowMetrics: () => ({
    online: true,
    cutoff: false,
    safeMaxW: 100,
    headroomW: 25,
    advisoryW: 75,
  }),
}));

jest.mock("@/services/electronicsService", () => ({
  fetchSelectedElectronics: jest.fn(),
}));

jest.mock("@/context/MonitoringContext", () => ({
  useMonitoringContext: () => ({
    monitoring: {
      battery_level: 50,
      current_load: 71,
      solar_input: 0,
      watt_hours: 600,
      voltage: 12,
      dod_status: null,
      time_remaining: "2h 30m",
      last_seen: new Date().toISOString(),
    },
    stale: false,
    deviceOnline: true,
    dbReadingFresh: true,
    refresh: jest.fn().mockResolvedValue(undefined),
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockFetchSelectedElectronics = jest.mocked(fetchSelectedElectronics);

type FetchedElectronic = Awaited<ReturnType<typeof fetchSelectedElectronics>>[number];

function fetchedElectronic(overrides: Partial<FetchedElectronic> = {}): FetchedElectronic {
  return {
    id: "app1",
    name: "Laptop",
    watts: 65,
    area: "Work",
    imageUrl: null,
    source: "custom",
    appId: "app1",
    ...overrides,
  } as FetchedElectronic;
}

function renderedText(tree: renderer.ReactTestRenderer): string {
  const chunks: string[] = [];

  function visit(node: unknown): void {
    if (typeof node === "string") {
      chunks.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node && typeof node === "object" && "children" in node) {
      visit((node as { children?: unknown }).children);
    }
  }

  visit(tree.toJSON());
  return chunks.join("");
}

async function renderScreen(): Promise<renderer.ReactTestRenderer> {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(React.createElement(ElectronicsScreen));
    await Promise.resolve();
  });
  return tree;
}

describe("ElectronicsScreen summary + advisory guide (no Unplug)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchSelectedElectronics.mockReset();
  });

  test("renders the plugged-in summary and advisory guide without any Unplug control", async () => {
    mockFetchSelectedElectronics.mockResolvedValueOnce([
      fetchedElectronic(),
      fetchedElectronic({
        id: "catalog:general:led-light-bulb",
        name: "LED Light Bulb",
        watts: 10,
        area: "General",
        source: "catalog",
        appId: "given1",
      }),
    ]);

    const tree = await renderScreen();
    const text = renderedText(tree);

    // Summary card replaces the old "Currently Plugged In" card.
    expect(text).toContain("Plugged-In Summary");
    expect(text).toContain("600.00 Wh");
    expect(text).toContain("71.00 W");
    expect(text).toContain("2 plugged");
    // Time Left mirrors the Battery Bank firmware time_remaining.
    expect(text).toContain("2h 30m");
    expect(text).toContain("~2h 30m remaining");
    expect(text).not.toContain("Currently Plugged In");

    // Advisory guide: status + detected watts + runtime.
    expect(text).toContain("Electronics Advisory Guide");
    expect(text).toContain("Laptop");
    expect(text).toContain("Detected 65.00 W");
    expect(text).toContain("Safe");

    // The plug-in lifecycle is zero-load driven; there is no
    // manual unplug button anywhere on the screen.
    const unplugNodes = tree.root.findAll(
      (node) =>
        typeof node.props.accessibilityLabel === "string" &&
        node.props.accessibilityLabel.startsWith("Unplug"),
    );
    expect(unplugNodes).toHaveLength(0);

    await act(async () => { tree.unmount(); });
  });

  test("What Can I Run Now analyzes typed watts and shows verdict + remaining Wh", async () => {
    mockFetchSelectedElectronics.mockResolvedValueOnce([]);

    const tree = await renderScreen();
    const input = tree.root
      .findAll((node) => node.props.accessibilityLabel === "Watts to check")
      .find((node) => typeof node.props.onChangeText === "function");
    expect(input).toBeDefined();

    await act(async () => {
      input!.props.onChangeText("50");
      await Promise.resolve();
    });

    const check = tree.root
      .findAll((node) => node.props.accessibilityLabel === "Check watts")
      .find((node) => typeof node.props.onPress === "function");
    expect(check).toBeDefined();

    await act(async () => {
      check!.props.onPress();
      await Promise.resolve();
    });

    const text = renderedText(tree);
    expect(text).toContain("SAFE");
    expect(text).toContain("50.00 W");
    expect(text).toContain("Battery remaining: 600.00 Wh");
    expect(text).toContain("If plugged:");

    await act(async () => { tree.unmount(); });
  });

  test("empty selection shows the no-electronics empty state", async () => {
    mockFetchSelectedElectronics.mockResolvedValueOnce([]);

    const tree = await renderScreen();
    const text = renderedText(tree);

    expect(text).toContain("No electronics plugged in");
    expect(text).toContain("0 plugged");
    expect(text).toContain("stable load of at least 1 W");

    await act(async () => { tree.unmount(); });
  });
});

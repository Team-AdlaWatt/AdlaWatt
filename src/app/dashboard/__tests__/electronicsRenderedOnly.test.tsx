import React from "react";
import renderer, { act } from "react-test-renderer";
import { DeviceEventEmitter } from "react-native";

import ElectronicsScreen from "@/app/dashboard/electronics";
import {
  ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
  ELECTRONICS_RENDERED_RESTORE_EVENT,
  type RenderedElectronicRestore,
} from "@/services/electronicsEvents";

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
  fetchSelectedElectronics: jest.fn().mockResolvedValue([
    {
      id: "app1",
      name: "Laptop",
      watts: 65,
      area: "Work",
      imageUrl: null,
      source: "custom",
      appId: "app1",
      catalogKey: null,
    },
  ]),
}));

const mockSupabaseFrom = jest.fn();
const mockGetAuthenticatedUserSafe = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: { from: (...args: unknown[]) => mockSupabaseFrom(...args) },
  getAuthenticatedUserSafe: (...args: unknown[]) => mockGetAuthenticatedUserSafe(...args),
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
      last_seen: new Date().toISOString(),
    },
    stale: false,
    deviceOnline: true,
    dbReadingFresh: true,
    refresh: jest.fn().mockResolvedValue(undefined),
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function findUnplugButton(
  tree: renderer.ReactTestRenderer,
  electronicsName = "Laptop",
) {
  return tree.root
    .findAll((node) => node.props.accessibilityLabel === `Unplug ${electronicsName}`)
    .find((node) => typeof node.props.onPress === "function");
}

async function renderScreen(): Promise<renderer.ReactTestRenderer> {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(React.createElement(ElectronicsScreen));
    await Promise.resolve();
  });
  return tree;
}

describe("ElectronicsScreen rendered-only Unplug + Recent restore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("Unplug removes only rendered item; Recent restoration renders it again without Supabase", async () => {
    const tree = await renderScreen();
    expect(renderedText(tree)).toContain("Currently Plugged In (1)");
    expect(findUnplugButton(tree)).toBeDefined();

    mockSupabaseFrom.mockClear();
    mockGetAuthenticatedUserSafe.mockClear();

    await act(async () => {
      findUnplugButton(tree)!.props.onPress();
      await Promise.resolve();
    });

    expect(renderedText(tree)).toContain("Currently Plugged In (0)");
    expect(findUnplugButton(tree)).toBeUndefined();
    expect(mockSupabaseFrom).not.toHaveBeenCalled();
    expect(mockGetAuthenticatedUserSafe).not.toHaveBeenCalled();

    // A registration/realtime/pull-to-refresh reload cannot restore a
    // locally removed `selection=true` row. Only rendered Recent restore can.
    await act(async () => {
      DeviceEventEmitter.emit(ELECTRONICS_REGISTRATION_COMPLETED_EVENT);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(renderedText(tree)).toContain("Currently Plugged In (0)");
    expect(findUnplugButton(tree)).toBeUndefined();
    expect(mockSupabaseFrom).not.toHaveBeenCalled();
    expect(mockGetAuthenticatedUserSafe).not.toHaveBeenCalled();

    const restored: RenderedElectronicRestore = {
      id: "app1",
      name: "Laptop",
      watts: 65,
      area: "Work",
      imageUrl: null,
      source: "custom",
      appId: "app1",
      catalogKey: null,
    };

    await act(async () => {
      DeviceEventEmitter.emit(ELECTRONICS_RENDERED_RESTORE_EVENT, restored);
      await Promise.resolve();
    });

    expect(renderedText(tree)).toContain("Currently Plugged In (1)");
    expect(findUnplugButton(tree)).toBeDefined();
    expect(mockSupabaseFrom).not.toHaveBeenCalled();
    expect(mockGetAuthenticatedUserSafe).not.toHaveBeenCalled();

    await act(async () => {
      tree.unmount();
    });
  });
});

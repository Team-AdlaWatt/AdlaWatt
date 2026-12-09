import React from "react";
import renderer, { act } from "react-test-renderer";
import { DeviceEventEmitter } from "react-native";

import ElectronicsScreen from "@/app/dashboard/electronics";
import { fetchSelectedElectronics } from "@/services/electronicsService";
import { ELECTRONICS_REGISTRATION_COMPLETED_EVENT } from "@/services/electronicsEvents";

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
  fetchSelectedElectronics: jest.fn(),
}));

const mockSupabaseFrom = jest.fn();
const mockUpdate = jest.fn();
const mockEqFirst = jest.fn();
const mockEqFinal = jest.fn();
const mockSelect = jest.fn();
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

async function press(node: { props: Record<string, unknown> }): Promise<void> {
  await act(async () => {
    const onPress = node.props.onPress as (() => void | Promise<void>) | undefined;
    await onPress?.();
    await Promise.resolve();
  });
}

describe("ElectronicsScreen selection-based Unplug + Recent restore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchSelectedElectronics.mockReset();
    mockSupabaseFrom.mockReset();
    mockUpdate.mockReset();
    mockEqFirst.mockReset();
    mockEqFinal.mockReset();
    mockSelect.mockReset();

    mockSupabaseFrom.mockReturnValue({ update: mockUpdate });
    mockUpdate.mockReturnValue({ eq: mockEqFirst });
    mockEqFirst.mockReturnValue({ eq: mockEqFinal });
    mockEqFinal.mockReturnValue({ select: mockSelect });
    // Mirrors Supabase `.update(...).select(...)`: return the
    // updated row so the screen can confirm `selection=false`.
    mockSelect.mockImplementation(async () => {
      const calls = mockEqFinal.mock.calls;
      const lastEq = calls[calls.length - 1];
      const appId = lastEq?.[0] === "app_id" ? lastEq[1] : undefined;
      return {
        data: appId ? [{ app_id: appId, selection: false }] : [],
        error: null,
      };
    });
    mockGetAuthenticatedUserSafe.mockResolvedValue({ id: "user1" });
  });

  test("custom Unplug sets selection=false by app_id + user_id; registration restore renders it; no delete/archive", async () => {
    const item = fetchedElectronic();
    mockFetchSelectedElectronics
      .mockResolvedValueOnce([item])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([item]);

    const tree = await renderScreen();
    expect(renderedText(tree)).toContain("Currently Plugged In (1)");

    mockSupabaseFrom.mockClear();
    await press(findUnplugButton(tree)! as unknown as { props: Record<string, unknown> });

    expect(mockSupabaseFrom).toHaveBeenCalledWith("electronics");
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({ selection: false });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty("archive");
    expect(mockEqFirst).toHaveBeenCalledWith("user_id", "user1");
    expect(mockEqFinal).toHaveBeenCalledWith("app_id", "app1");
    expect(renderedText(tree)).toContain("Currently Plugged In (0)");

    await act(async () => {
      DeviceEventEmitter.emit(ELECTRONICS_REGISTRATION_COMPLETED_EVENT);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderedText(tree)).toContain("Currently Plugged In (1)");
    expect(findUnplugButton(tree)).toBeDefined();
    expect(mockUpdate).toHaveBeenCalledTimes(1); // Recent restore is emitted separately; this test only reloads.

    await act(async () => { tree.unmount(); });
  });

  test("catalog Unplug matches app_id, not rendered catalog_key id", async () => {
    const catalogKey = "catalog:general:led-light-bulb";
    const item = fetchedElectronic({
      id: catalogKey,
      name: "LED Light Bulb",
      watts: 10,
      area: "Kitchen",
      source: "catalog",
      appId: "app_catalog1",
    });
    mockFetchSelectedElectronics
      .mockResolvedValueOnce([item])
      .mockResolvedValueOnce([]);

    const tree = await renderScreen();
    await press(
      findUnplugButton(tree, "LED Light Bulb")! as unknown as { props: Record<string, unknown> },
    );

    expect(mockUpdate).toHaveBeenCalledWith({ selection: false });
    expect(mockEqFinal).toHaveBeenCalledWith("app_id", "app_catalog1");
    expect(mockEqFinal).not.toHaveBeenCalledWith("app_id", catalogKey);
    expect(mockEqFinal).not.toHaveBeenCalledWith("app_id", item.id);

    await act(async () => { tree.unmount(); });
  });

  test("reported repro: leaving and remounting keeps item removed once selection=false", async () => {
    const item = fetchedElectronic();
    mockFetchSelectedElectronics
      .mockResolvedValueOnce([item]) // original rendered list
      .mockResolvedValueOnce([]) // reload after selection=false
      .mockResolvedValueOnce([]); // leave + remount reads persistent selection=false

    const firstTree = await renderScreen();
    await press(findUnplugButton(firstTree)! as unknown as { props: Record<string, unknown> });
    expect(renderedText(firstTree)).toContain("Currently Plugged In (0)");

    await act(async () => { firstTree.unmount(); });
    const remountedTree = await renderScreen();

    expect(renderedText(remountedTree)).toContain("Currently Plugged In (0)");
    expect(findUnplugButton(remountedTree)).toBeUndefined();
    expect(mockFetchSelectedElectronics).toHaveBeenCalledTimes(3);
    expect(mockUpdate).toHaveBeenCalledWith({ selection: false });

    await act(async () => { remountedTree.unmount(); });
  });

  test("Supabase error preserves rendered item and does not claim Unplug", async () => {
    const item = fetchedElectronic();
    mockFetchSelectedElectronics.mockResolvedValueOnce([item]);
    mockSelect.mockResolvedValueOnce({ data: null, error: { message: "denied" } });

    const tree = await renderScreen();
    await press(findUnplugButton(tree)! as unknown as { props: Record<string, unknown> });

    expect(renderedText(tree)).toContain("Currently Plugged In (1)");
    expect(findUnplugButton(tree)).toBeDefined();
    expect(mockFetchSelectedElectronics).toHaveBeenCalledTimes(1);

    await act(async () => { tree.unmount(); });
  });
});

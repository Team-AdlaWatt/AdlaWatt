import React from "react";
import renderer, { act } from "react-test-renderer";
import { DeviceEventEmitter } from "react-native";

import ElectronicsDetectionManager from "@/components/electronics/ElectronicsDetectionManager";
import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";
import {
  ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
  ELECTRONICS_RENDERED_RESTORE_EVENT,
} from "@/services/electronicsEvents";
import { registerElectronics } from "@/services/electronicsRegistration";

let mockOnSubmit: ((payload: MandatoryRegisterPayload) => Promise<void>) | null = null;

jest.mock("@/components/forms/MandatoryRegisterPanel", () => ({
  __esModule: true,
  default: (props: { onSubmit: (payload: MandatoryRegisterPayload) => Promise<void> }) => {
    mockOnSubmit = props.onSubmit;
    return null;
  },
}));
jest.mock("@/components/forms/OverloadModal", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/forms/UnpluggedPopupModal", () => ({ __esModule: true, default: () => null }));
jest.mock("expo-router", () => ({
  useNavigation: () => ({ addListener: jest.fn(() => jest.fn()) }),
}));
jest.mock("@/hooks/useLoadDetection", () => ({ useLoadDetection: jest.fn() }));
jest.mock("@/services/electronicsRegistration", () => ({ registerElectronics: jest.fn() }));

const mockRefreshMonitoring = jest.fn().mockResolvedValue(undefined);
jest.mock("@/context/MonitoringContext", () => ({
  useMonitoringContext: () => ({
    monitoring: null,
    stale: false,
    deviceOnline: true,
    dbReadingFresh: true,
    refresh: mockRefreshMonitoring,
  }),
}));
jest.mock("@/services/systemFlow", () => ({
  getSystemFlowMetrics: () => ({ online: true, cutoff: false, safeMaxW: 100 }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const detection = {
  id: "detection1",
  deltaWatts: 65,
  prevTotal: 6,
  newTotal: 71,
  suggestedName: "",
  currentLoadW: 71,
};

function recentPayload(
  overrides: Partial<MandatoryRegisterPayload> = {},
): MandatoryRegisterPayload {
  return {
    name: "Laptop",
    watts: 65,
    area: "Work",
    imageUri: null,
    imageMimeType: null,
    useDefaultImage: true,
    detection,
    source: "recent",
    catalogKey: null,
    appId: "app1",
    recentId: "app1",
    recentType: "custom",
    recentImageUrl: null,
    ...overrides,
  };
}

async function renderManager(): Promise<renderer.ReactTestRenderer> {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(React.createElement(ElectronicsDetectionManager));
    await Promise.resolve();
  });
  return tree;
}

describe("MandatoryRegisterPanel Recent rendered-only restoration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnSubmit = null;
  });

  test("custom Recent re-add emits rendered restore without registerElectronics or DB reload", async () => {
    const tree = await renderManager();
    expect(mockOnSubmit).not.toBeNull();

    const renderedRestore = jest.fn();
    const registrationCompleted = jest.fn();
    const renderedSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_RENDERED_RESTORE_EVENT,
      renderedRestore,
    );
    const registrationSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      registrationCompleted,
    );

    await act(async () => {
      await mockOnSubmit!(recentPayload());
    });

    expect(renderedRestore).toHaveBeenCalledWith({
      id: "app1",
      name: "Laptop",
      watts: 65,
      area: "Work",
      imageUrl: null,
      source: "custom",
      appId: "app1",
      catalogKey: null,
    });
    expect(registerElectronics).not.toHaveBeenCalled();
    expect(registrationCompleted).not.toHaveBeenCalled();
    expect(mockRefreshMonitoring).not.toHaveBeenCalled();

    renderedSubscription.remove();
    registrationSubscription.remove();
    await act(async () => { tree.unmount(); });
  });

  test("catalog Recent re-add uses app_id + catalog_key without table changes", async () => {
    const tree = await renderManager();
    const renderedRestore = jest.fn();
    const renderedSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_RENDERED_RESTORE_EVENT,
      renderedRestore,
    );

    await act(async () => {
      await mockOnSubmit!(recentPayload({
        name: "LED Light Bulb",
        watts: 10,
        area: "Kitchen",
        recentType: "given",
        recentId: "app_catalog1",
        appId: "app_catalog1",
        catalogKey: "catalog:general:led-light-bulb",
      }));
    });

    expect(renderedRestore).toHaveBeenCalledWith({
      id: "catalog:general:led-light-bulb",
      name: "LED Light Bulb",
      watts: 10,
      area: "Kitchen",
      imageUrl: null,
      source: "catalog",
      appId: "app_catalog1",
      catalogKey: "catalog:general:led-light-bulb",
    });
    expect(registerElectronics).not.toHaveBeenCalled();
    expect(mockRefreshMonitoring).not.toHaveBeenCalled();

    renderedSubscription.remove();
    await act(async () => { tree.unmount(); });
  });
});

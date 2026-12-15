import React from "react";
import renderer, { act } from "react-test-renderer";
import { DeviceEventEmitter } from "react-native";

import ElectronicsDetectionManager from "@/components/electronics/ElectronicsDetectionManager";
import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";
import { ELECTRONICS_REGISTRATION_COMPLETED_EVENT } from "@/services/electronicsEvents";
import {
  addWattsToFirstSelectedElectronics,
  clearSelectedElectronics,
} from "@/services/electronicsService";
import { registerElectronics } from "@/services/electronicsRegistration";

let mockOnSubmit: ((payload: MandatoryRegisterPayload) => Promise<void>) | null = null;
let mockPanelVisible = false;
let mockPromptProps: {
  visible: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
} | null = null;
let mockCapturedOptions: {
  onZeroLoad?: () => void;
  onConfirmed?: (event: unknown) => void;
} | null = null;
const mockAcknowledgeLoad = jest.fn();

jest.mock("@/components/forms/MandatoryRegisterPanel", () => ({
  __esModule: true,
  default: (props: {
    visible: boolean;
    onSubmit: (payload: MandatoryRegisterPayload) => Promise<void>;
  }) => {
    mockPanelVisible = props.visible;
    mockOnSubmit = props.onSubmit;
    return null;
  },
}));
jest.mock("@/components/forms/AnotherElectronicsPrompt", () => ({
  __esModule: true,
  default: (props: {
    visible: boolean;
    onConfirm: () => void;
    onDismiss: () => void;
  }) => {
    mockPromptProps = props;
    return null;
  },
}));
jest.mock("@/components/forms/OverloadModal", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/forms/UnpluggedPopupModal", () => ({ __esModule: true, default: () => null }));
jest.mock("expo-router", () => ({
  useNavigation: () => ({ addListener: jest.fn(() => jest.fn()) }),
}));
jest.mock("@/hooks/useLoadDetection", () => ({
  useLoadDetection: jest.fn((options: unknown) => {
    mockCapturedOptions = options as typeof mockCapturedOptions;
    return {
      detected: false,
      acknowledgeLoad: mockAcknowledgeLoad,
      reset: jest.fn(),
    };
  }),
}));
jest.mock("@/services/electronicsRegistration", () => ({ registerElectronics: jest.fn() }));
jest.mock("@/services/electronicsService", () => ({
  addWattsToFirstSelectedElectronics: jest.fn().mockResolvedValue(true),
  clearSelectedElectronics: jest.fn().mockResolvedValue(true),
}));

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

describe("MandatoryRegisterPanel Recent rendered + persisted restoration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOnSubmit = null;
    mockPanelVisible = false;
    mockPromptProps = null;
  });

  test("custom Recent re-add re-selects app_id through registerElectronics; no rendered-only event", async () => {
    const tree = await renderManager();
    const payload = recentPayload();
    const renderedRestore = jest.fn();
    const registrationCompleted = jest.fn();
    const renderedSubscription = DeviceEventEmitter.addListener(
      "electronics:rendered-restore",
      renderedRestore,
    );
    const registrationSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      registrationCompleted,
    );

    await act(async () => { await mockOnSubmit!(payload); });

    expect(registerElectronics).toHaveBeenCalledWith(payload);
    expect(registrationCompleted).toHaveBeenCalledTimes(1);
    expect(mockRefreshMonitoring).toHaveBeenCalledTimes(1);
    expect(renderedRestore).not.toHaveBeenCalled();

    renderedSubscription.remove();
    registrationSubscription.remove();
    await act(async () => { tree.unmount(); });
  });

  test("catalog Recent re-add preserves app_id + catalog_key + type=given; no insert/upsert duplicate in manager", async () => {
    const tree = await renderManager();
    const payload = recentPayload({
      name: "LED Light Bulb",
      watts: 10,
      area: "Kitchen",
      recentType: "given",
      recentId: "app_catalog1",
      appId: "app_catalog1",
      catalogKey: "catalog:general:led-light-bulb",
    });

    await act(async () => { await mockOnSubmit!(payload); });

    expect(registerElectronics).toHaveBeenCalledWith(expect.objectContaining({
      source: "recent",
      recentId: "app_catalog1",
      appId: "app_catalog1",
      recentType: "given",
      catalogKey: "catalog:general:led-light-bulb",
      name: "LED Light Bulb",
      watts: 10,
      area: "Kitchen",
    }));
    expect(registerElectronics).toHaveBeenCalledTimes(1);

    await act(async () => { tree.unmount(); });
  });

  test("registration failure leaves pending Recent event unprocessed and does not reload", async () => {
    const tree = await renderManager();
    const registrationCompleted = jest.fn();
    const registrationSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      registrationCompleted,
    );
    jest.mocked(registerElectronics).mockRejectedValueOnce(new Error("selection update denied"));

    await expect(mockOnSubmit!(recentPayload())).rejects.toThrow("selection update denied");
    expect(registrationCompleted).not.toHaveBeenCalled();
    expect(mockRefreshMonitoring).not.toHaveBeenCalled();

    registrationSubscription.remove();
    await act(async () => { tree.unmount(); });
  });

  test("a stable rise asks before registering; Yes opens the mandatory panel", async () => {
    const tree = await renderManager();

    act(() => {
      mockCapturedOptions?.onConfirmed?.({
        id: "jump1",
        trigger: "jump",
        prevTotalW: 20,
        newTotalW: 30,
        deltaWatts: 10,
        currentLoadW: 30,
        observedAt: 1,
      });
    });

    expect(mockPromptProps?.visible).toBe(true);
    expect(mockPanelVisible).toBe(false);

    act(() => {
      mockPromptProps?.onConfirm();
    });

    expect(mockPromptProps?.visible).toBe(false);
    expect(mockPanelVisible).toBe(true);

    await act(async () => { tree.unmount(); });
  });

  test("No on the verification prompt adds the extra watts to the first electronics and acknowledges", async () => {
    const tree = await renderManager();

    act(() => {
      mockCapturedOptions?.onConfirmed?.({
        id: "jump2",
        trigger: "jump",
        prevTotalW: 20,
        newTotalW: 30,
        deltaWatts: 10,
        currentLoadW: 30,
        observedAt: 1,
      });
    });

    expect(mockPromptProps?.visible).toBe(true);

    await act(async () => {
      mockPromptProps?.onDismiss();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(addWattsToFirstSelectedElectronics).toHaveBeenCalledTimes(1);
    expect(addWattsToFirstSelectedElectronics).toHaveBeenCalledWith(10);
    expect(mockAcknowledgeLoad).toHaveBeenCalledWith(30);
    expect(mockPromptProps?.visible).toBe(false);
    expect(mockPanelVisible).toBe(false);
    expect(registerElectronics).not.toHaveBeenCalled();

    await act(async () => { tree.unmount(); });
  });

  test("sustained zero load auto-clears plugged electronics and notifies the screen", async () => {
    const tree = await renderManager();
    const registrationCompleted = jest.fn();
    const registrationSubscription = DeviceEventEmitter.addListener(
      ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
      registrationCompleted,
    );

    await act(async () => {
      mockCapturedOptions?.onZeroLoad?.();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(clearSelectedElectronics).toHaveBeenCalledTimes(1);
    expect(registrationCompleted).toHaveBeenCalledTimes(1);

    registrationSubscription.remove();
    await act(async () => { tree.unmount(); });
  });
});

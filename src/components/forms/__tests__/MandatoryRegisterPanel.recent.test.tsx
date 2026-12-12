import React from "react";
import renderer, { act } from "react-test-renderer";

import MandatoryRegisterPanel, {
  type AdviceLevel,
  type MandatoryRegisterPayload,
  type PlugInDetection,
  type RecentElectronic,
} from "@/components/forms/MandatoryRegisterPanel";

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));
jest.mock("@/components/forms/recentImageSource", () => ({
  recentImageSourceFor: () => 1,
}));
jest.mock("@/services/electronicsPhotoService", () => ({
  prefetchElectronicsPhotos: jest.fn(),
}));
jest.mock("@/components/ui/DropdownModal", () => ({
  DropdownModal: () => null,
  RadioOptionRow: () => null,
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
jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    overlay: "rgba(0,0,0,0.4)",
    surface: "#FFFFFF",
    primary: "#0B7A4B",
    secondary: "#EEEEEE",
    text: "#111111",
    textSecondary: "#444444",
    headerBackground: "#FFFFFF",
    headerContent: "#111111",
    error: "#DC2626",
    onPrimary: "#FFFFFF",
    elevated: "#FFFFFF",
    cardBorder: "#E5E7EB",
    warning: "#D97706",
    dashboard: { gridBorder: "#E5E7EB" },
  }),
}));

const recentElectronic: RecentElectronic = {
  id: "app1",
  name: "Laptop",
  watts: 65,
  area: "Work",
  imageUrl: null,
  type: "custom",
  catalogKey: null,
};

jest.mock("@/services/recentElectronics", () => ({
  getRecentElectronics: jest.fn().mockResolvedValue([
    {
      id: "app1",
      name: "Laptop",
      watts: 65,
      area: "Work",
      imageUrl: null,
      type: "custom",
      catalogKey: null,
    },
  ]),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const detection: PlugInDetection = {
  id: "detection1",
  deltaWatts: 65,
  prevTotal: 6,
  newTotal: 71,
  suggestedName: "",
  currentLoadW: 71,
};

const safeAdvice = (): AdviceLevel => ({
  label: "Safe",
  bg: "#DCFCE7",
  text: "#166534",
});

function findPressable(tree: renderer.ReactTestRenderer, label: string) {
  return tree.root
    .findAll((node) => node.props.accessibilityLabel === label)
    .find((node) => typeof node.props.onPress === "function" && !node.props.disabled);
}

function findMatchingRecent(tree: renderer.ReactTestRenderer) {
  return tree.root
    .findAll((node) =>
      typeof node.props.accessibilityLabel === "string" &&
      node.props.accessibilityLabel.startsWith(`${recentElectronic.name},`) &&
      node.props.accessibilityLabel.includes("matches detected") &&
      !node.props.disabled,
    )
    .find((node) => typeof node.props.onPress === "function");
}

describe("MandatoryRegisterPanel Recent payload", () => {
  test("Recent submit emits source=recent + app_id + restoration details, not registration fields", async () => {
    const onSubmit: jest.MockedFunction<
      (payload: MandatoryRegisterPayload) => Promise<void>
    > = jest.fn();
    onSubmit.mockResolvedValue(undefined);
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        React.createElement(MandatoryRegisterPanel, {
          visible: true,
          detection,
          queueCount: 1,
          capacityViolationFor: () => null,
          adviceFor: safeAdvice,
          currentLoadW: 71,
          remainingWh: 600,
          onSubmit,
          onMinimize: jest.fn(),
        }),
      );
      await Promise.resolve();
    });

    await act(async () => {
      findPressable(tree, "Recent electronics")!.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    const matchingRecent = findMatchingRecent(tree);
    expect(matchingRecent).toBeDefined();

    await act(async () => {
      matchingRecent!.props.onPress();
      await Promise.resolve();
    });

    const saveButton = findPressable(tree, "Save and Track Electronics");
    expect(saveButton).toBeDefined();

    await act(async () => {
      saveButton!.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name: recentElectronic.name,
      watts: recentElectronic.watts,
      // Custom rows are no longer room-tagged; re-adds save "Custom".
      area: "Custom",
      detection,
      source: "recent",
      appId: recentElectronic.id,
      recentId: recentElectronic.id,
      recentType: "custom",
      catalogKey: null,
      imageUri: null,
      imageMimeType: null,
    }));
    expect(onSubmit.mock.calls[0][0].source).toBe("recent");

    await act(async () => { tree.unmount(); });
  }, 15000);
});

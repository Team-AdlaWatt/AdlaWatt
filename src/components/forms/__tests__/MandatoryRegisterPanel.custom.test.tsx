import React from "react";
import renderer, { act } from "react-test-renderer";

import MandatoryRegisterPanel, {
  type AdviceLevel,
  type MandatoryRegisterPayload,
  type PlugInDetection,
} from "@/components/forms/MandatoryRegisterPanel";
import * as ImagePicker from "expo-image-picker";

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));
jest.mock("@/components/forms/recentImageSource", () => ({ recentImageSourceFor: () => 1 }));
jest.mock("@/services/electronicsPhotoService", () => ({ prefetchElectronicsPhotos: jest.fn() }));
jest.mock("@/services/recentElectronics", () => ({ getRecentElectronics: jest.fn().mockResolvedValue([]) }));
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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const detection: PlugInDetection = {
  id: "detection1",
  deltaWatts: 20,
  prevTotal: 6,
  newTotal: 26,
  suggestedName: "",
  currentLoadW: 26,
};

const safeAdvice = (): AdviceLevel => ({
  label: "Safe",
  bg: "#DCFCE7",
  text: "#166534",
});

function findInput(tree: renderer.ReactTestRenderer, label: string) {
  const input = tree.root
    .findAll((node) => node.props.accessibilityLabel === label)
    .find((node) => typeof node.props.onChangeText === "function");
  expect(input).toBeDefined();
  return input!;
}

function findSave(tree: renderer.ReactTestRenderer) {
  const save = tree.root
    .findAll(
      (node) =>
        node.props.accessibilityLabel === "Save and Track Electronics" &&
        typeof node.props.onPress === "function",
    )[0];
  expect(save).toBeDefined();
  return save!;
}

function findPressable(tree: renderer.ReactTestRenderer, label: string) {
  const node = tree.root
    .findAll(
      (n) =>
        n.props.accessibilityLabel === label &&
        typeof n.props.onPress === "function",
    )[0];
  expect(node).toBeDefined();
  return node!;
}

function renderPanel(onSubmit: jest.MockedFunction<
  (payload: MandatoryRegisterPayload) => Promise<void>
>) {
  return renderer.create(
    React.createElement(MandatoryRegisterPanel, {
      visible: true,
      detection,
      queueCount: 1,
      capacityViolationFor: () => null,
      adviceFor: safeAdvice,
      currentLoadW: 26,
      remainingWh: 600,
      onSubmit,
      onMinimize: jest.fn(),
    }),
  );
}

describe("MandatoryRegisterPanel custom electronics", () => {
  test("hardware watts are read-only; name + optional image submit area=Custom, source=detected", async () => {
    const onSubmit: jest.MockedFunction<
      (payload: MandatoryRegisterPayload) => Promise<void>
    > = jest.fn();
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        React.createElement(MandatoryRegisterPanel, {
          visible: true,
          detection,
          queueCount: 1,
          capacityViolationFor: () => null,
          adviceFor: safeAdvice,
          currentLoadW: 26,
          remainingWh: 600,
          onSubmit,
          onMinimize: jest.fn(),
        }),
      );
      await Promise.resolve();
    });

    // No editable watts or area fields exist anymore.
    expect(
      tree.root.findAll((node) => node.props.accessibilityLabel === "Exact Watts"),
    ).toHaveLength(0);
    expect(
      tree.root.findAll((node) => node.props.accessibilityLabel === "Area"),
    ).toHaveLength(0);

    // The detected watts render read-only from the hardware delta.
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).toContain("20.00 W");
    expect(rendered).toContain("read-only");
    expect(rendered).toContain("Minimize (Auto-returns in 20s)");

    expect(findSave(tree).props.disabled).toBe(true);

    await act(async () => {
      findInput(tree, "Electronics Name").props.onChangeText("Kitchen Light");
      await Promise.resolve();
    });

    expect(findSave(tree).props.disabled).toBe(false);

    await act(async () => {
      await findSave(tree).props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name: "Kitchen Light",
      watts: 20,
      area: "Custom",
      source: "detected", // `registerElectronics` maps this to `electronics.type='custom'`
      catalogKey: null,
      appId: null,
      imageUri: null,
      imageMimeType: null,
      useDefaultImage: true,
      detection,
    }));

    const payload = onSubmit.mock.calls[0][0];
    expect(payload.name.trim()).toBe("Kitchen Light");
    expect(payload.watts).toBe(20);
    expect(payload.area).toBe("Custom");
    expect(payload.source).not.toBe("recent");
    expect(payload.source).not.toBe("catalog");
    expect(payload.source).not.toBe("custom"); // `source=custom` is rendered output, not panel source

    await act(async () => { tree.unmount(); });
  });

  test("mandatory registration failure shows submitError + no successful rendered claim; pending not forcibly skipped", async () => {
    const onSubmit: jest.MockedFunction<
      (payload: MandatoryRegisterPayload) => Promise<void>
    > = jest.fn();
    onSubmit.mockRejectedValueOnce(new Error("electronics insert denied"));
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        React.createElement(MandatoryRegisterPanel, {
          visible: true,
          detection,
          queueCount: 1,
          capacityViolationFor: () => null,
          adviceFor: safeAdvice,
          remainingWh: 600,
          onSubmit,
          onMinimize: jest.fn(),
        }),
      );
      await Promise.resolve();
    });

    await act(async () => {
      findInput(tree, "Electronics Name").props.onChangeText("Desk Lamp");
      await Promise.resolve();
    });
    await act(async () => {
      await findSave(tree).props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tree.toJSON())).toContain("electronics insert denied");
    expect(JSON.stringify(tree.toJSON())).not.toContain("rendered-only");
    expect(findSave(tree).props.disabled).toBe(false);

    await act(async () => { tree.unmount(); });
  });

  test("picked photo flows into the submit payload (imageUri + mime)", async () => {
    const requestPerm = ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock;
    const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;
    requestPerm.mockResolvedValue({ granted: true });
    launch.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///picked.jpg", mimeType: "image/jpeg" }],
    });

    const onSubmit: jest.MockedFunction<
      (payload: MandatoryRegisterPayload) => Promise<void>
    > = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderPanel(onSubmit);
      await Promise.resolve();
    });

    await act(async () => {
      findInput(tree, "Electronics Name").props.onChangeText("Desk Fan");
      await Promise.resolve();
    });
    await act(async () => {
      await findPressable(tree, "Upload Photo").props.onPress();
      await Promise.resolve();
    });

    await act(async () => {
      await findSave(tree).props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name: "Desk Fan",
      imageUri: "file:///picked.jpg",
      imageMimeType: "image/jpeg",
      useDefaultImage: false,
    }));

    await act(async () => { tree.unmount(); });
  });

  test("picker failure is shown instead of silently saving without an image", async () => {
    const requestPerm = ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock;
    const launch = ImagePicker.launchImageLibraryAsync as jest.Mock;
    requestPerm.mockResolvedValue({ granted: true });
    launch.mockRejectedValueOnce(new Error("picker unavailable"));

    const onSubmit: jest.MockedFunction<
      (payload: MandatoryRegisterPayload) => Promise<void>
    > = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderPanel(onSubmit);
      await Promise.resolve();
    });

    await act(async () => {
      await findPressable(tree, "Upload Photo").props.onPress();
      await Promise.resolve();
    });

    expect(JSON.stringify(tree.toJSON())).toContain(
      "Couldn't open your photo library",
    );
    expect(onSubmit).not.toHaveBeenCalled();

    await act(async () => { tree.unmount(); });
  });
});

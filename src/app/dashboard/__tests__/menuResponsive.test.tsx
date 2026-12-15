import React from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import renderer, { act } from "react-test-renderer";

import { Colors } from "@/constants/colors";
import { Routes } from "@/constants/routes";

import SettingsScreen from "../menu";

let mockWidth = 320;

jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  const mocked = Object.create(actual);
  Object.defineProperty(mocked, "__esModule", { value: true });
  Object.defineProperty(mocked, "useWindowDimensions", {
    value: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
  });
  return mocked;
});

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/ui/Copyright", () => () => null);
jest.mock("@/components/ui/PasswordInput", () => () => null);
jest.mock("@/components/ui/DropdownModal", () => ({
  __esModule: true,
  DropdownModal: () => null,
}));
jest.mock("@/components/layout/ScreenContainer2", () => ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("ScreenContainer2", null, children);
});
jest.mock("@/components/layout/ScreenHeaderCard", () => ({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("ScreenHeaderCard", null, title, subtitle);
});
jest.mock("@/components/ui/AppText", () => ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("AppText", null, children);
});
jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => {
    const { Colors } = jest.requireActual<typeof import("@/constants/colors")>(
      "@/constants/colors",
    );
    return { ...Colors.light, glass: Colors.glass, dashboard: Colors.light.dashboard };
  },
}));
jest.mock("@/hooks/useTypography", () => ({
  useTypography: () => ({ scaledSize: (size: number) => size, family: "Inter", weight: "400" }),
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, tMenu: (key: string) => key, i18n: { language: "en" } }),
}));
jest.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ refreshProfile: jest.fn().mockResolvedValue(undefined) }),
}));
jest.mock("@/services/auth", () => ({
  getCurrentUserProfile: jest.fn().mockResolvedValue({ success: false }),
  updateAccount: jest.fn(),
}));
jest.mock("@/services/activityLogService", () => ({
  logProfile: { usernameUpdated: jest.fn(), emailPending: jest.fn(), emailUpdated: jest.fn() },
}));
jest.mock("@/services/signOut", () => ({ performSignOut: jest.fn() }));
jest.mock("@/lib/supabase", () => ({ supabase: { from: jest.fn() } }));

const mountedTrees: renderer.ReactTestRenderer[] = [];

function renderAtWidth(width: number): renderer.ReactTestRenderer {
  mockWidth = width;
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<SettingsScreen />);
  });
  mountedTrees.push(tree);
  return tree;
}

function findViewsByTestId(tree: renderer.ReactTestRenderer, testID: string) {
  return tree.root.findAllByProps({ testID }).filter((node) => node.type === View);
}

function findPressableByLabel(tree: renderer.ReactTestRenderer, label: string) {
  const node = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(
      (pressable) =>
        typeof pressable.props.onPress === "function" &&
        typeof pressable.props.style === "function",
    );
  if (!node) throw new Error(`Pressable not found: ${label}`);
  return node;
}

function flattenedStyle(style: StyleProp<ViewStyle> | undefined): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
}

function pressableStyles(pressable: renderer.ReactTestInstance): ViewStyle {
  const style = pressable.props.style;
  const resolved = typeof style === "function" ? style({ pressed: false }) : style;
  return flattenedStyle(resolved);
}

function renderedText(tree: renderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

afterEach(() => {
  while (mountedTrees.length > 0) {
    const tree = mountedTrees.pop();
    if (tree) act(() => tree.unmount());
  }
  jest.clearAllMocks();
});

describe("SettingsScreen responsive dashboard menu", () => {
  it("preserves all existing shortcuts, copy, icons, labels, and actions", () => {
    const tree = renderAtWidth(430);
    const output = renderedText(tree);

    for (const key of [
      "menu.title",
      "menu.subtitle",
      "menu.accountProfile",
      "menu.addDevice",
      "menu.preferences",
      "menu.userManual",
      "menu.components",
      "menu.activityLogs",
      "menu.aboutUs",
      "menu.logoutTitle",
      "menu.openAccountProfile",
      "menu.openAddDevice",
      "menu.openPreferences",
      "menu.openUserManual",
      "menu.openComponents",
      "menu.openActivityLogs",
      "menu.openAboutUs",
      "menu.logoutA11y",
    ]) {
      expect(output).toContain(key);
    }

    if (Platform.OS !== "ios") {
      expect(output).toContain("menu.exitTitle");
      expect(output).toContain("menu.exitAppA11y");
    } else {
      expect(output).not.toContain("menu.exitTitle");
      expect(output).not.toContain("menu.exitAppA11y");
    }

    for (const icon of [
      "person",
      "bluetooth",
      "settings",
      "book-outline",
      "hardware-chip",
      "list",
      "information-circle",
      "log-out-outline",
      ...(Platform.OS !== "ios" ? ["exit-outline"] : []),
    ]) {
      expect(output).toContain(`"name":"${icon}"`);
    }

    const pressables = tree.root
      .findAll(() => true)
      .filter(
        (node) =>
          node.props.accessibilityRole === "button" &&
          typeof node.props.onPress === "function",
      );
    expect(pressables.length).toBeGreaterThan(0);
    for (const pressable of pressables) {
      expect(pressable.props.onPress).toBeInstanceOf(Function);
      expect(pressable.props.accessibilityRole).toBe("button");
      expect(pressable.props.accessibilityLabel).toBeTruthy();
    }
  });

  it.each([320, 430])(
    "uses wrapped app grid and side-by-side session actions on phone width %i",
    (width) => {
      const tree = renderAtWidth(width);

      const grid = findViewsByTestId(tree, "menu-grid")[0];
      expect(flattenedStyle(grid.props.style)).toMatchObject({
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 10,
      });

      const session = findViewsByTestId(tree, "menu-session-actions")[0];
      expect(flattenedStyle(session.props.style)).toMatchObject({
        flexDirection: "row",
        flexWrap: "nowrap",
        gap: 10,
      });

      const account = findPressableByLabel(tree, "menu.openAccountProfile");
      const addDevice = findPressableByLabel(tree, "menu.openAddDevice");
      const preferences = findPressableByLabel(tree, "menu.openPreferences");

      // Add Device is the main full-width rectangle action above the grid.
      expect(pressableStyles(addDevice)).toMatchObject({
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        minHeight: 60,
        borderColor: Colors.light.primary,
        borderWidth: 2,
        borderRadius: 16,
      });

      // Secondary cards keep the old 2-column arrangement (2x3 grid).
      for (const label of [
        "menu.openAccountProfile",
        "menu.openPreferences",
        "menu.openUserManual",
        "menu.openComponents",
        "menu.openActivityLogs",
        "menu.openAboutUs",
      ]) {
        expect(pressableStyles(findPressableByLabel(tree, label))).toMatchObject({
          flexBasis: "48%",
          flexGrow: 1,
          flexShrink: 1,
          minWidth: 0,
          minHeight: 48,
        });
      }

      const logout = findPressableByLabel(tree, "menu.logoutA11y");
      expect(pressableStyles(logout)).toMatchObject({ flex: 1, minWidth: 0 });
    },
  );

  it.each([640, 768])("keeps 2-column menu grid on tablet width %i", (width) => {
    const tree = renderAtWidth(width);
    const grid = findViewsByTestId(tree, "menu-grid")[0];
    expect(flattenedStyle(grid.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
      justifyContent: "flex-start",
    });
    const session = findViewsByTestId(tree, "menu-session-actions")[0];
    expect(flattenedStyle(session.props.style)).toMatchObject({ flexDirection: "row", flexWrap: "nowrap" });

    const addDevice = findPressableByLabel(tree, "menu.openAddDevice");
    expect(pressableStyles(addDevice)).toMatchObject({ width: "100%", flexDirection: "row" });
  });

  it("matches Dashboard card + icon-chip shapes + tokens + routing without copy changes", async () => {
    const { router } = jest.requireMock("expo-router") as { router: { push: jest.Mock } };
    const tree = renderAtWidth(430);
    const addDevice = findPressableByLabel(tree, "menu.openAddDevice");
    const account = findPressableByLabel(tree, "menu.openAccountProfile");

    // Main Add Device action: rectangle row, primary border, dashboard card tokens.
    expect(pressableStyles(addDevice)).toMatchObject({
      width: "100%",
      flexDirection: "row",
      borderWidth: 2,
      borderRadius: 16,
      borderColor: Colors.light.primary,
      backgroundColor: Colors.light.surface,
      padding: 14,
      gap: 12,
      minHeight: 60,
    });

    const iconChips = tree.root.findAllByType(View).filter((node) => {
      const style = flattenedStyle(node.props.style);
      return style.width === 40 && style.height === 40 && style.borderRadius === 12;
    });
    expect(iconChips.length).toBe(7);
    const chipBgs = iconChips.map((chip) => flattenedStyle(chip.props.style).backgroundColor);
    // 6 secondary grid cards keep the standard dashboard chip; Add Device uses primary as the main action.
    expect(chipBgs.filter((bg) => bg === Colors.light.dashboard.pvIconBg)).toHaveLength(6);
    expect(chipBgs.filter((bg) => bg === Colors.light.primary)).toHaveLength(1);
    for (const chip of iconChips) {
      expect(flattenedStyle(chip.props.style)).toMatchObject({
        width: 40,
        height: 40,
        borderRadius: 12,
        flexShrink: 0,
      });
    }

    const rendered = renderedText(tree);
    expect(rendered).toContain('"name":"person"');
    expect(rendered).toContain('"name":"settings"');

    await act(async () => {
      addDevice.props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith(Routes.ADD_DEVICE);
    expect(account.props.onPress).toBeInstanceOf(Function);
  });
});

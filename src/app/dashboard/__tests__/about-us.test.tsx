import React from "react";
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import renderer, { act } from "react-test-renderer";

import { Colors } from "@/constants/colors";

import AboutUsScreen from "../about-us";

let mockWidth = 390;
const mockTheme = { primary: "#00805A", fontFamily: "Inter", fontScale: 1 };
jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  const mocked = Object.create(actual);
  Object.defineProperty(mocked, "useWindowDimensions", {
    value: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
  });
  return mocked;
});

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/layout/ScreenContainer2", () => ({ children }: { children: React.ReactNode }) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("ScreenContainer2", null, children);
});
jest.mock("@/components/layout/ScreenHeaderCard", () => ({ title, subtitle }: { title: string; subtitle?: string }) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("ScreenHeaderCard", null, title, subtitle);
});
jest.mock("@/components/ui/AppText", () => ({ children }: { children: React.ReactNode }) => {
  const ReactModule = jest.requireActual<typeof import("react")>("react");
  return ReactModule.createElement("AppText", null, children);
});
jest.mock("@/components/ui/Copyright", () => () => null);
jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => {
    const { Colors } = jest.requireActual<typeof import("@/constants/colors")>("@/constants/colors");
    return { ...Colors.light, glass: Colors.glass, dashboard: Colors.light.dashboard };
  },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const { useWindowDimensions: mockedUseWindowDimensions } = jest.requireMock("react-native") as {
  useWindowDimensions: () => { width: number; height: number; scale: number; fontScale: number };
};

const mountedTrees: renderer.ReactTestRenderer[] = [];

function renderAtWidth(width: number): renderer.ReactTestRenderer {
  mockWidth = width;
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<AboutUsScreen />);
  });
  mountedTrees.push(tree);
  return tree;
}

function findViewsByTestId(tree: renderer.ReactTestRenderer, testID: string) {
  return tree.root.findAllByProps({ testID }).filter((node) => node.type === View);
}

function flattenedStyle(style: StyleProp<ViewStyle> | undefined): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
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

describe("AboutUsScreen responsive dashboard UI", () => {
  it("renders the Option C content and keeps the screen informational (no pressables)", () => {
    const tree = renderAtWidth(390);
    const output = renderedText(tree);

    for (const key of [
      "dashboard.about.title",
      "dashboard.about.subtitle",
      "dashboard.about.teamName",
      "dashboard.about.teamBio",
      "dashboard.about.developers",
      "dashboard.about.roleProgrammer",
      "dashboard.about.roleDocumenter",
      "dashboard.about.roleDataAnalyst",
      "dashboard.about.contactDetails",
      "dashboard.about.pillMonitor",
      "dashboard.about.pillRecommend",
      "dashboard.about.pillProtect",
      "dashboard.about.emailLabel",
    ]) {
      expect(output).toContain(key);
    }

    for (const text of ["Francis Adrian Idul", "Rhics T. Geonzon", "Troy M. Rojo", "adlawatt@gmail.com", "v1.0.0", "Northern Bukidnon State College"]) {
      expect(output).toContain(text);
    }

    const iconNames = tree.root.findAll((node) => node.props.name).map((node) => node.props.name);
    expect(iconNames).toContain("mail-outline");
    expect(iconNames).not.toContain("call-outline");

    // 3 developer photos + 1 brand icon
    expect(tree.root.findAllByType(Image)).toHaveLength(4);
    expect(tree.root.findAllByType(Pressable)).toHaveLength(0);
  });

  it("uses 56x56 rounded-square developer photos and dashboard-shaped cards", () => {
    const tree = renderAtWidth(390);

    const images = tree.root.findAllByType(Image);
    const developerPhotos = images.filter((img) => String(img.props.accessibilityLabel || "").includes("profile photo"));
    expect(developerPhotos).toHaveLength(3);
    for (const photo of developerPhotos) {
      const photoStyle = flattenedStyle(photo.props.style);
      expect(photoStyle.width).toBe(56);
      expect(photoStyle.height).toBe(56);
      expect(photoStyle.borderRadius).toBe(12);
    }

    const grid = findViewsByTestId(tree, "about-developer-grid")[0];
    expect(flattenedStyle(grid.props.style).gap).toBe(10);

    const info = findViewsByTestId(tree, "about-developer-info")[0];
    expect(flattenedStyle(info.props.style)).toMatchObject({ minWidth: 0, flexShrink: 1 });

    const cards = tree.root.findAllByType(View).filter((node) => flattenedStyle(node.props.style).borderWidth === 2);
    expect(cards.length).toBeGreaterThanOrEqual(3);

    const iconChip = findViewsByTestId(tree, "about-contact-icon-chip")[0];
    expect(flattenedStyle(iconChip.props.style)).toMatchObject({ width: 40, height: 40, borderRadius: 12 });
  });

  it("keeps tablet developer/contact arrangements and exposes a single email contact row", () => {
    const tree = renderAtWidth(768);

    const grid = findViewsByTestId(tree, "about-developer-grid")[0];
    expect(flattenedStyle(grid.props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap", alignItems: "stretch" });

    const profiles = findViewsByTestId(tree, "about-developer-profile");
    const profileStyles = profiles.map((node) => flattenedStyle(node.props.style));
    expect(profileStyles[0]).toMatchObject({ flexBasis: "100%", flexGrow: 1, flexShrink: 1 });
    expect(profileStyles[1]).toMatchObject({ flexBasis: "48%", flexGrow: 1, flexShrink: 1 });
    expect(profileStyles[2]).toMatchObject({ flexBasis: "48%", flexGrow: 1, flexShrink: 1 });

    const contactList = findViewsByTestId(tree, "about-contact-list")[0];
    expect(flattenedStyle(contactList.props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap" });

    const contacts = findViewsByTestId(tree, "about-contact-item");
    expect(contacts).toHaveLength(1);
    expect(flattenedStyle(contacts[0].props.style)).toMatchObject({ flexBasis: "48%", flexGrow: 1, flexShrink: 1, minWidth: 0 });
  });

  it("keeps phone layout stacked (no contact row wrapping)", () => {
    expect(mockedUseWindowDimensions().width).toBeGreaterThanOrEqual(0);
    const tree = renderAtWidth(320);
    const contactList = findViewsByTestId(tree, "about-contact-list")[0];
    expect(flattenedStyle(contactList.props.style).flexDirection).toBeUndefined();
    const contacts = findViewsByTestId(tree, "about-contact-item");
    expect(contacts).toHaveLength(1);
  });
});

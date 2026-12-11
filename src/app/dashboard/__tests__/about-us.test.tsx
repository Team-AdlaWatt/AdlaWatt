import React from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import renderer, { act } from "react-test-renderer";

import { Colors } from "@/constants/colors";

import AboutUsScreen from "../about-us";

let mockWidth = 320;

jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  const mocked = Object.create(actual);

  Object.defineProperty(mocked, "__esModule", {
    value: true,
  });
  Object.defineProperty(mocked, "useWindowDimensions", {
    value: () => ({
      width: mockWidth,
      height: 800,
      scale: 1,
      fontScale: 1,
    }),
  });

  return mocked;
});

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/ui/Copyright", () => () => null);

jest.mock(
  "@/components/layout/ScreenContainer2",
  () => ({
    children,
  }: {
    children: React.ReactNode;
  }) => {
    const ReactModule = jest.requireActual<
      typeof import("react")
    >("react");

    return ReactModule.createElement(
      "ScreenContainer2",
      null,
      children,
    );
  },
);

jest.mock(
  "@/components/layout/ScreenHeaderCard",
  () => ({
    title,
    subtitle,
  }: {
    title: string;
    subtitle?: string;
  }) => {
    const ReactModule = jest.requireActual<
      typeof import("react")
    >("react");

    return ReactModule.createElement(
      "ScreenHeaderCard",
      null,
      title,
      subtitle,
    );
  },
);

jest.mock("@/components/ui/AppText", () => ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const ReactModule = jest.requireActual<
    typeof import("react")
  >("react");

  return ReactModule.createElement(
    "AppText",
    null,
    children,
  );
});

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => {
    const { Colors } = jest.requireActual<
      typeof import("@/constants/colors")
    >("@/constants/colors");

    return {
      ...Colors.light,
      glass: Colors.glass,
    };
  },
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const mountedTrees: renderer.ReactTestRenderer[] = [];

function renderAtWidth(
  width: number,
): renderer.ReactTestRenderer {
  mockWidth = width;

  let tree!: renderer.ReactTestRenderer;

  act(() => {
    tree = renderer.create(<AboutUsScreen />);
  });

  mountedTrees.push(tree);
  return tree;
}

function flattenedStyle(
  style: StyleProp<ViewStyle> | undefined,
): ViewStyle {
  return StyleSheet.flatten(style) ?? {};
}

function renderedText(
  tree: renderer.ReactTestRenderer,
): string {
  return JSON.stringify(tree.toJSON());
}

function findViewsByTestId(
  tree: renderer.ReactTestRenderer,
  testID: string,
) {
  return tree.root
    .findAllByProps({ testID })
    .filter((node) => node.type === View);
}

afterEach(() => {
  while (mountedTrees.length > 0) {
    const tree = mountedTrees.pop();

    if (tree) {
      act(() => tree.unmount());
    }
  }
});

describe("AboutUsScreen responsive dashboard UI", () => {
  it("preserves existing copy, profiles, contacts, and non-pressable rendering", () => {
    const tree = renderAtWidth(430);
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
      "dashboard.about.dev1Bio",
      "dashboard.about.dev2Bio",
      "dashboard.about.dev3Bio",
      "dashboard.about.contactDetails",
    ]) {
      expect(output).toContain(key);
    }

    for (const text of [
      "Francis Adrian Idul",
      "Rhics T. Geonzon",
      "Troy M. Rojo",
      "+63 XXX XXX XXXX",
      "adlawatt@gmail.com",
    ]) {
      expect(output).toContain(text);
    }

    const icons = tree.root.findAllByType("Ionicons" as never);
    const iconNames = icons.map(
      (icon) => icon.props.name,
    );

    expect(iconNames).toContain("call-outline");
    expect(iconNames).toContain("mail-outline");
    expect(tree.root.findAllByType(Image)).toHaveLength(3);
    expect(tree.root.findAllByType(Pressable)).toHaveLength(0);

    const outputNodes = tree.root.findAll(() => true);
    expect(
      outputNodes.some(
        (node) => node.props.numberOfLines === 1,
      ),
    ).toBe(false);
  });

  it("keeps phone arrangements stacked while matching dashboard card shapes", () => {
    const tree = renderAtWidth(430);

    const grid = findViewsByTestId(
      tree,
      "about-developer-grid",
    )[0];
    const gridStyle = flattenedStyle(grid.props.style);

    expect(gridStyle.flexDirection).toBeUndefined();
    expect(gridStyle.flexWrap).toBeUndefined();
    expect(gridStyle.gap).toBe(10);

    const profiles = findViewsByTestId(
      tree,
      "about-developer-profile",
    );

    expect(profiles).toHaveLength(3);

    for (const profile of profiles) {
      expect(
        flattenedStyle(profile.props.style).flexBasis,
      ).toBeUndefined();
    }

    const info = findViewsByTestId(
      tree,
      "about-developer-info",
    )[0];
    const infoStyle = flattenedStyle(info.props.style);

    expect(infoStyle).toMatchObject({
      borderWidth: 2,
      borderRadius: 16,
      padding: 14,
      borderColor: Colors.light.dashboard.cardBorder,
      backgroundColor: Colors.light.surface,
      minWidth: 0,
      flexShrink: 1,
    });
    expect(infoStyle.height).toBeUndefined();

    const iconChip = findViewsByTestId(
      tree,
      "about-contact-icon-chip",
    )[0];

    expect(flattenedStyle(iconChip.props.style)).toMatchObject({
      width: 40,
      height: 40,
      borderRadius: 12,
    });
  });

  it("uses asymmetric lead + supporting profiles and two-up contacts on tablet", () => {
    const tree = renderAtWidth(640);

    const grid = findViewsByTestId(
      tree,
      "about-developer-grid",
    )[0];
    const gridStyle = flattenedStyle(grid.props.style);

    expect(gridStyle).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
    });

    const profiles = findViewsByTestId(
      tree,
      "about-developer-profile",
    );
    const profileStyles = profiles.map((profile) =>
      flattenedStyle(profile.props.style),
    );

    expect(profileStyles[0]).toMatchObject({
      flexBasis: "100%",
      flexGrow: 1,
      flexShrink: 1,
    });
    expect(profileStyles[1]).toMatchObject({
      flexBasis: "48%",
      flexGrow: 1,
      flexShrink: 1,
    });
    expect(profileStyles[2]).toMatchObject({
      flexBasis: "48%",
      flexGrow: 1,
      flexShrink: 1,
    });

    const contactList = findViewsByTestId(
      tree,
      "about-contact-list",
    )[0];

    expect(flattenedStyle(contactList.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
    });

    const contacts = findViewsByTestId(
      tree,
      "about-contact-item",
    );

    expect(contacts).toHaveLength(2);

    for (const contact of contacts) {
      expect(flattenedStyle(contact.props.style)).toMatchObject({
        flexBasis: "48%",
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 0,
      });
    }
  });

  it("keeps narrow phones compact without shrinking protected copy", () => {
    const tree = renderAtWidth(320);

    const firstPhoto = tree.root
      .findAllByType(Image)[0];
    const photoStyle = flattenedStyle(
      firstPhoto.props.style,
    );

    expect(photoStyle.width).toBe(72);
    expect(photoStyle.height).toBe(72);

    const contactList = findViewsByTestId(
      tree,
      "about-contact-list",
    )[0];

    expect(
      flattenedStyle(contactList.props.style).flexDirection,
    ).toBeUndefined();
  });
});

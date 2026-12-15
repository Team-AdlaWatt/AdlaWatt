// Report saved panel tests.
//
// Generation must stop at this panel with no automatic share
// sheet; Share exists only as a button inside it, between Open
// file and Done. These lock the button order + actions and the
// hidden-by-default behavior when no share handler is given.

import React from "react";

import {
  act,
  create,
  type ReactTestRenderer,
} from "react-test-renderer";

import ReportSavedModal from "@/components/ui/ReportSavedModal";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("@/components/ui/AppText", () => {
  const ReactModule =
    jest.requireActual<typeof import("react")>(
      "react",
    );
  const { Text } =
    jest.requireActual<
      typeof import("react-native")
    >("react-native");

  return {
    __esModule: true,
    default: (props: Record<string, unknown>) =>
      ReactModule.createElement(
        Text,
        props,
        props.children as React.ReactNode,
      ),
  };
});

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    primary: "green",
    onPrimary: "white",
    text: "black",
    textSecondary: "gray",
    elevated: "white",
    border: "gray",
    selectedWash: "lightgray",
  }),
}));

const OPEN_LABEL = "dashboard.analytics.reportOpenFile";
const SHARE_LABEL = "dashboard.analytics.reportShareFile";
const DONE_LABEL = "dashboard.analytics.reportDone";

function renderPanel(
  handlers: {
    onOpen?: () => void;
    onShare?: () => void;
    onClose?: () => void;
  },
) {
  let renderer: ReactTestRenderer | null = null;

  act(() => {
    renderer = create(
      React.createElement(ReportSavedModal, {
        visible: true,
        result: {
          filename: "adlawatt_all_daily_report_2026-12-15.pdf",
          folderLabel: "Device storage",
          shareTitle: "All PDF Report",
        },
        onOpen: handlers.onOpen ?? jest.fn(),
        onShare: handlers.onShare,
        onClose: handlers.onClose ?? jest.fn(),
      }),
    );
  });

  return renderer as unknown as ReactTestRenderer;
}

function buttonLabels(tree: ReactTestRenderer): string[] {
  // One logical button matches several layers (composite
  // Pressable + host views) — dedupe, keeping traversal order.
  return [
    ...new Set(
      tree.root
        .findAllByProps({ accessibilityRole: "button" })
        .map((node) =>
          String(node.props.accessibilityLabel),
        ),
    ),
  ];
}

function pressButton(
  tree: ReactTestRenderer,
  label: string,
) {
  const button = tree.root.findByProps({
    accessibilityLabel: label,
    accessibilityRole: "button",
  });

  act(() => {
    button.props.onPress();
  });
}

describe("ReportSavedModal", () => {
  it("shows Open file, Share file, Done in order and fires each action", () => {
    const onOpen = jest.fn();
    const onShare = jest.fn();
    const onClose = jest.fn();

    const tree = renderPanel({ onOpen, onShare, onClose });

    expect(buttonLabels(tree)).toEqual([
      OPEN_LABEL,
      SHARE_LABEL,
      DONE_LABEL,
    ]);
    expect(JSON.stringify(tree.toJSON())).toContain(
      "adlawatt_all_daily_report_2026-12-15.pdf",
    );

    pressButton(tree, SHARE_LABEL);
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();

    pressButton(tree, OPEN_LABEL);
    expect(onOpen).toHaveBeenCalledTimes(1);

    pressButton(tree, DONE_LABEL);
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      tree.unmount();
    });
  });

  it("hides Share file when no share handler is supplied", () => {
    const tree = renderPanel({});

    expect(buttonLabels(tree)).toEqual([
      OPEN_LABEL,
      DONE_LABEL,
    ]);

    act(() => {
      tree.unmount();
    });
  });
});

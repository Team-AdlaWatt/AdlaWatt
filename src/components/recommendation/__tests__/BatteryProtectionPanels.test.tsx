import React from "react";
import { AccessibilityInfo } from "react-native";
import renderer, { act } from "react-test-renderer";

import BatteryProtectionPanels from "../BatteryProtectionPanels";
import type { ProtectionState } from "@/services/batteryProtection";

let mockCriticalActive = true;

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  const mocked = Object.create(actual);
  const ReactModule = jest.requireActual<
    typeof import("react")
  >("react");

  Object.defineProperty(mocked, "__esModule", {
    value: true,
  });
  Object.defineProperty(mocked, "Modal", {
    value: ({
      visible,
      children,
    }: {
      visible?: boolean;
      children?: React.ReactNode;
    }) =>
      visible
        ? ReactModule.createElement(
            "Modal",
            null,
            children,
          )
        : null,
  });

  return mocked;
});

jest.mock("@/components/ui/AppText", () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: React.ReactNode;
  }) => <>{children}</>,
}));

jest.mock("@/context/CriticalWarningContext", () => ({
  useCriticalWarning: () => ({
    active: mockCriticalActive,
    recovering: false,
  }),
}));

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    warning: "#F59E0B",
    error: "#EF4444",
    onPrimary: "#FFFFFF",
    onSurface: "#1C1B1F",
    onSurfaceMuted: "#747775",
    overlay: "rgba(0,0,0,0.4)",
    elevated: "#FFFFFF",
    surface: "#FFFFFF",
    border: "#D8D2C2",
    primary: "#00805A",
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key === "batteryProtection.review"
        ? "Review electronics"
        : key,
  }),
}));

const protection: ProtectionState = {
  level: "critical",
  reasons: [],
  newLoadDeltaW: 0,
};

function renderPanel({
  active = true,
  onCriticalReview = jest.fn(),
}: {
  active?: boolean;
  onCriticalReview?: jest.Mock;
} = {}) {
  mockCriticalActive = active;

  let tree!: renderer.ReactTestRenderer;

  act(() => {
    tree = renderer.create(
      <BatteryProtectionPanels
        protection={protection}
        usableWh={0}
        usablePercent={0}
        onCriticalReview={onCriticalReview}
      />,
    );
  });

  return { tree, onCriticalReview };
}

function setCriticalActive(
  tree: renderer.ReactTestRenderer,
  active: boolean,
) {
  mockCriticalActive = active;

  act(() => {
    tree.update(
      <BatteryProtectionPanels
        protection={protection}
        usableWh={0}
        usablePercent={0}
        onCriticalReview={jest.fn()}
      />,
    );
  });
}

function findPressable(
  tree: renderer.ReactTestRenderer,
  label: string,
) {
  const node = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(
      (pressable) =>
        typeof pressable.props.onPress ===
        "function",
    );

  if (!node) {
    throw new Error(`Pressable not found: ${label}`);
  }

  return node;
}

function criticalModalVisible(
  tree: renderer.ReactTestRenderer,
): boolean {
  return tree.root
    .findAll(
      (node) =>
        node.props.accessibilityRole === "button",
    )
    .some(
      (node) =>
        node.props.accessibilityLabel ===
        "Minimize, auto-returns in 20 seconds",
    );
}

function press(
  tree: renderer.ReactTestRenderer,
  label: string,
) {
  act(() => {
    findPressable(tree, label).props.onPress();
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockCriticalActive = true;
});

test("Minimize is below Review electronics and only temporarily hides cutoff", () => {
  const { tree } = renderPanel();

  const buttons = tree.root
    .findAll(
      (node) =>
        node.props.accessibilityRole === "button",
    )
    .map((node) => node.props.accessibilityLabel);

  expect(buttons).toContain("Review electronics");
  expect(buttons).toContain(
    "Minimize, auto-returns in 20 seconds",
  );
  expect(
    buttons.indexOf("Review electronics"),
  ).toBeLessThan(
    buttons.indexOf(
      "Minimize, auto-returns in 20 seconds",
    ),
  );

  expect(criticalModalVisible(tree)).toBe(true);
  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  expect(criticalModalVisible(tree)).toBe(false);

  act(() => tree.unmount());
});

test("Minimize returns panel after exactly 20 seconds if cutoff remains active", () => {
  const { tree } = renderPanel();

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );

  expect(criticalModalVisible(tree)).toBe(false);

  act(() => {
    jest.advanceTimersByTime(19_999);
  });
  expect(criticalModalVisible(tree)).toBe(false);

  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(criticalModalVisible(tree)).toBe(true);

  act(() => tree.unmount());
});

test("clears timer + resets minimized when cutoff clears", () => {
  const { tree } = renderPanel();

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  expect(criticalModalVisible(tree)).toBe(false);

  setCriticalActive(tree, false);
  expect(criticalModalVisible(tree)).toBe(false);

  act(() => {
    jest.advanceTimersByTime(30_000);
  });

  setCriticalActive(tree, true);
  expect(criticalModalVisible(tree)).toBe(true);

  act(() => tree.unmount());
});

test("repeated Minimize restarts 20-second timer", () => {
  const { tree } = renderPanel();

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  act(() => {
    jest.advanceTimersByTime(15_000);
  });

  // Panel is hidden; verify restart by returning + minimizing again.
  act(() => {
    jest.advanceTimersByTime(5_000);
  });
  expect(criticalModalVisible(tree)).toBe(true);

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  act(() => {
    jest.advanceTimersByTime(19_999);
  });
  expect(criticalModalVisible(tree)).toBe(false);
  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(criticalModalVisible(tree)).toBe(true);

  act(() => tree.unmount());
});

test("Review electronics handler unchanged; Minimize does not clear cutoff", () => {
  const { tree, onCriticalReview } = renderPanel();

  press(tree, "Review electronics");
  expect(onCriticalReview).toHaveBeenCalledTimes(1);

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  expect(mockCriticalActive).toBe(true);
  expect(onCriticalReview).toHaveBeenCalledTimes(1);

  act(() => tree.unmount());
});

test("unmount clears pending reopen timer", () => {
  const { tree } = renderPanel();

  press(
    tree,
    "Minimize, auto-returns in 20 seconds",
  );
  expect(jest.getTimerCount()).toBeGreaterThan(0);

  act(() => tree.unmount());
  expect(jest.getTimerCount()).toBe(0);
});

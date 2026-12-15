import React from "react";

import {
  act,
  create,
  type ReactTestRenderer,
} from "react-test-renderer";

import NotificationCard from "@/components/NotificationCard";
import {
  isNotificationType,
  type NotificationType,
} from "@/types/notifications";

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
    t: (
      key: string,
      options?: { label?: string },
    ) =>
      options?.label
        ? `${key}|${options.label}`
        : key,
  }),
}));

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    accentContent: "green",
    border: "gray",
    error: "red",
    surface: "white",
    text: "black",
    textSecondary: "gray",
  }),
}));

function renderNotification(type: NotificationType) {
  expect(isNotificationType(type)).toBe(true);

  let renderer: ReactTestRenderer | null = null;

  act(() => {
    renderer = create(
      React.createElement(NotificationCard, {
        notification: {
          id: `notification-${type}`,
          title: "System update",
          message: "Current status changed.",
          date: "Dec 09, 2026",
          time: "12:00 PM",
          type,
          isRead: false,
        },
      }),
    );
  });

  return renderer as unknown as ReactTestRenderer;
}

describe("NotificationCard type recognition", () => {
  it("renders Normal notifications distinctly", () => {
    const renderer = renderNotification("normal");
    const icon = renderer.root.findByProps({
      name: "notifications-outline",
    });

    expect(icon.props.accessibilityLabel).toBe(
      "notificationCard.newTypeA11y|dashboard.notifications.typeNormal",
    );
    expect(icon.props.color).toBe("green");
    expect(
      renderer.root.findAllByProps({
        name: "alert-circle-outline",
      }),
    ).toHaveLength(0);

    act(() => renderer.unmount());
  });

  it("renders Alert notifications distinctly", () => {
    const renderer = renderNotification("alert");
    const icon = renderer.root.findByProps({
      name: "alert-circle-outline",
    });

    expect(icon.props.accessibilityLabel).toBe(
      "notificationCard.newTypeA11y|dashboard.notifications.typeAlert",
    );
    expect(icon.props.color).toBe("red");
    expect(
      renderer.root.findAllByProps({
        name: "notifications-outline",
      }),
    ).toHaveLength(0);

    act(() => renderer.unmount());
  });
});

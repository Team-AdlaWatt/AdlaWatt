import React from "react";
import renderer from "react-test-renderer";

import UserManualScreen from "../user-manual";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/layout/ScreenContainer2", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);
jest.mock("@/components/ui/AppLogo", () => () => null);
jest.mock("@/components/ui/Copyright", () => () => null);
jest.mock("@/components/ui/AppText", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);

jest.mock("@/components/ManualCallout", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);

jest.mock(
  "@/components/ManualSectionCard",
  () => {
    const React = jest.requireActual<
      typeof import("react")
    >("react");

    function ManualSectionCardMock({
      title,
      children,
    }: {
      title: string;
      children: React.ReactNode;
    }) {
      return React.createElement(
        "ManualSectionCard",
        { title },
        children,
      );
    }

    function ManualSubRowMock({
      label,
      children,
    }: {
      label: string;
      children: React.ReactNode;
    }) {
      return React.createElement(
        "ManualSubRow",
        { label },
        children,
      );
    }

    return {
      __esModule: true,
      default: ManualSectionCardMock,
      ManualSubRow: ManualSubRowMock,
    };
  },
);

jest.mock("@/components/ManualOpenButton", () => {
  const React = jest.requireActual<
    typeof import("react")
  >("react");

  function ManualOpenButtonMock({
    label,
    route,
  }: {
    label: string;
    route: unknown;
  }) {
    return React.createElement("ManualOpenButton", {
      label,
      route,
    });
  }

  return ManualOpenButtonMock;
});

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    background: "#fff",
    border: "#000",
    cardBorder: "#000",
    glass: { white: "#fff" },
    primaryText: "#000",
    surface: "#fff",
    text: "#000",
    textSecondary: "#000",
  }),
}));

jest.mock("@/hooks/useScrollToTopController", () => ({
  useScrollToTopController: () => ({
    reportScroll: () => undefined,
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

function renderManual(): string {
  let tree: renderer.ReactTestRenderer | null = null;

  renderer.act(() => {
    tree = renderer.create(<UserManualScreen />);
  });

  const rendered = JSON.stringify(
    tree!.toJSON(),
  );

  renderer.act(() => {
    tree!.unmount();
  });

  return rendered;
}

describe("UserManualScreen current system updates", () => {
  it("documents SPI TFT display screens and live dashboard data", () => {
    const rendered = renderManual();

    expect(rendered).toContain("SPI TFT Display");
    expect(rendered).toContain(
      "Shows minimal live data from real-time monitoring on the Dashboard.",
    );
    expect(rendered).toContain(
      "Includes a QR code screen for downloading the app.",
    );
    expect(rendered).toContain(
      "Includes a Wi-Fi connection screen for connecting to Wi-Fi.",
    );
  });

  it("documents Add Device setup and preferences accurately", () => {
    const rendered = renderManual();

    expect(rendered).toContain(
      "Menu: Account, Add Device, and Preferences",
    );
    expect(rendered).toContain("Add Device");
    expect(rendered).toContain(
      "Tap Scan for Devices, then select your AdlaWatt device. Tap Scan Again if it is not listed.",
    );
    expect(rendered).toContain(
      "Under Wi-Fi Configuration, enter Network Name (SSID) and Wi-Fi Password.",
    );
    expect(rendered).toContain(
      "Under Account, confirm Monitoring assignment verified.",
    );
    expect(rendered).toContain(
      "Tap Send Configuration and wait for Configuration saved successfully.",
    );

    for (const preference of [
      "Guidance Messages",
      "Reminders",
      "Email Notifications",
      "Times New Roman",
      "System Default",
      "Cebuano (Bisaya)",
    ]) {
      expect(rendered).toContain(preference);
    }

    expect(rendered).not.toContain("Color Blind Mode");
    expect(rendered).not.toContain(
      "English / Filipino / Cebuano",
    );
  });

  it("links to Add Device and Preferences and includes setup FAQs", () => {
    const rendered = renderManual();

    expect(rendered).toContain(
      '"route":"/dashboard/add-device"',
    );
    expect(rendered).toContain(
      '"route":"/dashboard/preferences"',
    );
    expect(rendered).toContain(
      "Can't find or connect the AdlaWatt device in Add Device?",
    );
    expect(rendered).toContain(
      "Wi-Fi setup or provisioning failed?",
    );
  });
});

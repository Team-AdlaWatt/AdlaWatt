import { Image } from "react-native";
import React from "react";
import renderer, { act } from "react-test-renderer";

import ElectronicsScreen from "../electronics";
import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const MOCK_CUSTOM_URL =
  "https://example.test/electronics-images/user-1/custom.jpg";
const MOCK_CATALOG_KEY = "catalog:general:led-light-bulb";

jest.mock("@/services/electronicsService", () => ({
  fetchSelectedElectronics: jest.fn(async () => [
    {
      id: "custom-1",
      name: "My Custom Light",
      watts: 12,
      area: "Kitchen",
      source: "custom",
      imageUrl: MOCK_CUSTOM_URL,
      appId: "custom-1",
      catalogKey: null,
      display: "12W",
      level: "light",
      selected: true,
    },
    {
      id: MOCK_CATALOG_KEY,
      name: "LED Light Bulb",
      watts: 12,
      area: "Kitchen",
      source: "catalog",
      imageUrl: null,
      appId: "given-1",
      catalogKey: null,
      display: "12W",
      level: "light",
      selected: true,
    },
  ]),
}));

jest.mock("@/context/MonitoringContext", () => ({
  useMonitoringContext: () => ({
    monitoring: null,
    stale: false,
    deviceOnline: false,
    dbReadingFresh: false,
    refresh: jest.fn(async () => {}),
  }),
}));

jest.mock("@/hooks/useTableRealtimeRefresh", () => ({
  useTableRealtimeRefresh: jest.fn(),
}));

jest.mock("@/hooks/useScrollToTopController", () => ({
  useScrollToTopController: () => ({}),
}));

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/layout/ScreenContainer2", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);
jest.mock("@/components/layout/ScreenHeaderCard", () => () => null);
jest.mock("@/components/ui/Copyright", () => () => null);
jest.mock("@/components/PullRefreshScroll", () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: React.ReactNode;
  }) => children,
}));

describe("Currently Plugged In electronics images", () => {
  it("renders uploaded custom image_url + bundled catalog image", async () => {
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(<ElectronicsScreen />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const sources = tree.root
      .findAllByType(Image)
      .map((image) => image.props.source);

    expect(sources).toEqual(
      expect.arrayContaining([{ uri: MOCK_CUSTOM_URL }]),
    );
    expect(sources).toEqual(
      expect.arrayContaining([
        CATALOG_IMAGES[MOCK_CATALOG_KEY],
      ]),
    );

    // Both rendered image locations receive at least one source;
    // filter out no accidental default-only rendering.
    expect(sources).not.toEqual([
      CATALOG_IMAGES.default,
    ]);

    await act(async () => {
      tree.unmount();
    });
  });
});

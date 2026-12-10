import React from "react";
import renderer, { act } from "react-test-renderer";

import ComponentsScreen from "../components";

const INA226_IMAGE = require("@/assets/images/components/INA226.png");

const mockComponentStatusBox = jest.fn(
  (_props: Record<string, unknown>) => null,
);

jest.mock("@/components/forms/ComponentStatusBox", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) =>
    mockComponentStatusBox(props),
}));

type MockQuery = {
  select: (columns: string) => MockQuery;
  eq: (column: string, value: string) => MockQuery;
  order: (
    column: string,
    options: { ascending: boolean },
  ) => Promise<{
    data: Array<{
      component_id: string;
      component_name: string;
      status: boolean;
    }>;
    error: null;
  }>;
};

const mockQuery: MockQuery = {
  select: () => mockQuery,
  eq: () => mockQuery,
  order: () =>
    Promise.resolve({
      data: [
        {
          component_id: "ina-solar",
          component_name: "INA226 Solar",
          status: true,
        },
        {
          component_id: "ina-load",
          component_name: "INA226 Load",
          status: true,
        },
      ],
      error: null,
    }),
};

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(async () => ({
    id: "user-1",
  })),
  supabase: {
    from: jest.fn(() => mockQuery),
    removeChannel: jest.fn(),
  },
}));

jest.mock("@/context/MonitoringContext", () => ({
  useMonitoringContext: () => ({
    connectionStatus: "online",
  }),
}));

jest.mock("@/services/realtimeResubscribe", () => ({
  subscribeResilientChannel: jest.fn(() => ({
    stop: jest.fn(),
  })),
}));

jest.mock("@/components/layout/Navbar", () => () => null);
jest.mock("@/components/layout/ScreenContainer2", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);
jest.mock("@/components/layout/ScreenHeaderCard", () => () => null);
jest.mock("@/components/ui/Copyright", () => () => null);
jest.mock("@/components/ui/EmptyState", () => () => null);
jest.mock("@/components/ui/SlidingToggle", () => ({
  SlidingToggle: () => null,
}));
jest.mock("@/hooks/useScrollToTopController", () => ({
  useScrollToTopController: () => ({}),
}));

describe("Components INA226 rendering", () => {
  it("passes bundled INA226.png to both INA226 Solar and INA226 Load", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ComponentsScreen />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const renderedNames = mockComponentStatusBox.mock.calls
      .map((call) => call[0])
      .filter((props) =>
        String(props.name).startsWith("INA226"),
      );

    expect(renderedNames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "INA226 Solar",
          imageSource: INA226_IMAGE,
        }),
        expect.objectContaining({
          name: "INA226 Load",
          imageSource: INA226_IMAGE,
        }),
      ]),
    );

    tree.unmount();
  });
});

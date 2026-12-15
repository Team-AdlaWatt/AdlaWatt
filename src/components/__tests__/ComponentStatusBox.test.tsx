import React from "react";
import { Image, type ImageProps } from "react-native";
import renderer, { act } from "react-test-renderer";

import ComponentStatusBox from "@/components/forms/ComponentStatusBox";

jest.mock("@/components/ui/AppText", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => {
    const ReactModule = jest.requireActual<typeof import("react")>("react");
    return ReactModule.createElement("AppText", null, children);
  },
}));

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    bar: { capsule: "#ddd" },
    error: "#f00",
    primary: "#0f0",
    primaryDark: "#060",
    textSecondary: "#666",
    text: "#111",
    surface: "#fff",
    surfaceVariant: "#f5f5f5",
    placeholder: "#eee",
    errorWash: "#fee",
    dashboard: { batPillBg: "#dff", cardBorder: "#0a0", cardRadius: 16 },
  }),
}));

describe("ComponentStatusBox", () => {
  it("renders image, name, status pill, and load/error diagnostics", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const source = 123;
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        <ComponentStatusBox name="INA226 Solar" status="Active" imageSource={source} />,
      );
    });

    let image = tree.root.findByType(Image);
    expect(image.props.source).toBe(source);
    expect(image.props.resizeMode).toBe("contain");
    expect(image.props.accessibilityLabel).toBe("INA226 Solar");

    const output = JSON.stringify(tree.toJSON());
    expect(output).toContain("INA226 Solar");
    expect(output).toContain("Active");

    const props = image.props as ImageProps;
    await act(async () => {
      props.onLoad?.({} as never);
    });

    image = tree.root.findByType(Image);
    const errorHandler = image.props.onError as
      | ((event: { nativeEvent: { error: string } }) => void)
      | undefined;
    await act(async () => {
      errorHandler?.({ nativeEvent: { error: "decode failed" } });
    });

    expect(warn).toHaveBeenCalledWith(
      "Component image failed to load",
      "INA226 Solar",
      "decode failed",
    );
    warn.mockRestore();
  });
});

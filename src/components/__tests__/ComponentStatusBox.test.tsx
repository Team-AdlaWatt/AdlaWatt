import React from "react";
import {
  Image,
  type ImageProps,
} from "react-native";
import renderer, { act } from "react-test-renderer";

import ComponentStatusBox from "@/components/forms/ComponentStatusBox";

jest.mock("@/components/ui/AppText", () => ({
  children,
}: {
  children: React.ReactNode;
}) => children);

jest.mock("@/hooks/useAppColors", () => ({
  useAppColors: () => ({
    bar: { capsule: "#ddd" },
    error: "#f00",
    primary: "#0f0",
  }),
}));

jest.mock("@/components/forms/electronicsCard", () => ({
  useElectronicsCardStyles: () => ({
    boxSlim: {},
    imageContainer: {},
    image: { width: 100, height: 100 },
    name: {},
  }),
}));

describe("ComponentStatusBox image rendering", () => {
  it("renders supplied INA226 source with contain sizing and load/error diagnostics", async () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => {});
    const source = 123; // Metro returns a numeric asset id.
    let tree!: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        <ComponentStatusBox
          name="INA226 Solar"
          status="Active"
          imageSource={source}
        />,
      );
    });

    let image = tree.root.findByType(Image);
    expect(image.props.source).toBe(source);
    expect(image.props.resizeMode).toBe("contain");
    expect(image.props.accessibilityLabel).toBe(
      "INA226 Solar",
    );

    const props = image.props as ImageProps;
    await act(async () => {
      props.onLoad?.({} as never);
    });

    image = tree.root.findByType(Image);
    const errorHandler = image.props.onError as
      | ((event: { nativeEvent: { error: string } }) => void)
      | undefined;
    await act(async () => {
      errorHandler?.({
        nativeEvent: { error: "decode failed" },
      });
    });

    expect(warn).toHaveBeenCalledWith(
      "Component image failed to load",
      "INA226 Solar",
      "decode failed",
    );

    warn.mockRestore();
  });
});

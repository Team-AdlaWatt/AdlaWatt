import { ActivityIndicator, Image } from "react-native";
import React from "react";
import renderer, { act } from "react-test-renderer";

import NeutralShell from "@/components/ui/NeutralShell";
import { Colors } from "@/constants/colors";

describe("NeutralShell shared splash", () => {
  it("renders 180x72 AdlaWatt logo + loading circle below with spacing; no buttons or extra text", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<NeutralShell />);
    });

    const image = tree.root.findByType(Image);
    const spinner = tree.root.findByType(ActivityIndicator);
    const output = JSON.stringify(tree.toJSON());

    expect(image.props.source).toBeDefined();
    expect(image.props.resizeMode).toBe("contain");
    expect(image.props.style).toEqual({
      width: 180,
      height: 72,
    });
    expect(image.props.accessibilityLabel).toBe("AdlaWatt");

    expect(spinner.props.size).toBe("large");
    expect(spinner.props.color).toBe(Colors.light.primary);
    expect(spinner.props.style).toEqual({
      marginTop: 20,
      transform: [{ scale: 0.85 }],
    });
    expect(spinner.props.accessibilityLabel).toBe("Loading");

    expect(output).not.toContain("Continue");
    expect(output).not.toContain("Loading…");
    expect(output).not.toContain("Loading...");
  });
});

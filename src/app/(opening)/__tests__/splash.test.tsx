import { ActivityIndicator, Pressable } from "react-native";
import React from "react";
import renderer, { act } from "react-test-renderer";

import SplashScreen from "../splash";

let mockFontsLoaded = false;
let mockAuthLoaded = false;
let mockIsSignedIn = false;

const mockReplace = jest.fn();

jest.mock("@/hooks/useAppFonts", () => ({
  useAppFonts: () => mockFontsLoaded,
}));

jest.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    isLoaded: mockAuthLoaded,
    isSignedIn: mockIsSignedIn,
  }),
}));

jest.mock("@/services/auth", () => ({
  getCurrentUserProfile: jest.fn(async () => ({
    success: true,
    onboardingCompleted: true,
    role: "household",
  })),
  resolveOnboardingAwareRoute: jest.fn(
    () => "/dashboard",
  ),
}));

jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) =>
      mockReplace(...args),
  },
}));

describe("AdlaWatt splash", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockFontsLoaded = false;
    mockAuthLoaded = false;
    mockIsSignedIn = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("renders shared NeutralShell + loading circle only; no Continue button", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<SplashScreen />);
    });

    const output = JSON.stringify(tree.toJSON());
    expect(output).toContain("adlawatt-logo.png");
    expect(output).toContain("Loading");
    expect(output).not.toContain("Continue");
    expect(output).not.toContain("Loading + logo");

    expect(
      tree.root.findAllByType(ActivityIndicator),
    ).toHaveLength(1);
    expect(tree.root.findAllByType(Pressable)).toHaveLength(0);
  });

  it("does not auto-advance before ready; advances automatically after 2 seconds when ready", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<SplashScreen />);
    });

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(mockReplace).not.toHaveBeenCalled();

    mockFontsLoaded = true;
    mockAuthLoaded = true;
    mockIsSignedIn = true;
    await act(async () => {
      tree.update(<SplashScreen />);
    });

    act(() => {
      jest.advanceTimersByTime(1999);
    });
    expect(mockReplace).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockReplace).toHaveBeenCalledWith("/dashboard");
    expect(mockReplace).not.toHaveBeenCalledWith(
      expect.objectContaining({ disabled: true }),
    );
  });
});

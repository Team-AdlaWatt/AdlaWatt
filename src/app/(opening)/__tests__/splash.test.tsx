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

jest.mock("@/components/ui/AppText", () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: React.ReactNode;
  }) => require("react").createElement("Text", null, children),
}));

function button(
  tree: renderer.ReactTestRenderer,
  label: string,
) {
  const match = tree.root.findAll(
    (node) => node.props.accessibilityLabel === label,
  )[0];
  if (!match) throw new Error(`Missing button: ${label}`);
  return match;
}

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

  it("shows Loading + logo, does not auto-advance, and can be opened once ready", async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<SplashScreen />);
    });

    expect(JSON.stringify(tree.toJSON())).toContain(
      "adlawatt-logo.png",
    );
    expect(button(tree, "Loading").props.disabled).toBe(true);

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(mockReplace).not.toHaveBeenCalled();

    mockFontsLoaded = true;
    mockAuthLoaded = true;
    mockIsSignedIn = true;
    await act(async () => {
      tree.update(<SplashScreen />);
    });

    const continueButton = button(tree, "Continue");
    expect(continueButton.props.disabled).toBe(false);

    await act(async () => {
      await continueButton.props.onPress();
    });

    expect(mockReplace).toHaveBeenCalledWith("/dashboard");
  });
});

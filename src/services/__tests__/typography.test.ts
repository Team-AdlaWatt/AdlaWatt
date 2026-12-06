import {
  DEFAULT_TYPOGRAPHY,
  CANONICAL_FONT_SIZE,
} from "@/services/settings";
import {
  FONT_SCALES,
  getFontFamilyName,
  getFontScale,
  shouldApplyFontWeight,
} from "@/services/typography";
import {
  DashboardMedium,
  DASHBOARD_MEDIUM_FONT_FAMILY,
  DASHBOARD_MEDIUM_FONT_SIZE,
  DASHBOARD_MEDIUM_SCALE,
} from "@/constants/dashboardMedium";

describe("Medium canonical typography", () => {
  it("uses Dashboard Medium as app-wide standard", () => {
    expect(FONT_SCALES.Medium).toBe(1);
    expect(getFontScale("Medium")).toBe(1);
    expect(getFontScale(DASHBOARD_MEDIUM_FONT_SIZE)).toBe(1);

    expect(DEFAULT_TYPOGRAPHY.fontSize).toBe("Medium");
    expect(DEFAULT_TYPOGRAPHY.fontFamily).toBe("Inter");
    expect(CANONICAL_FONT_SIZE).toBe("Medium");

    expect(DASHBOARD_MEDIUM_FONT_SIZE).toBe("Medium");
    expect(DASHBOARD_MEDIUM_FONT_FAMILY).toBe("Inter");
    expect(DASHBOARD_MEDIUM_SCALE).toBe(1);
    expect(DashboardMedium.fontSize).toBe("Medium");
    expect(DashboardMedium.fontFamily).toBe("Inter");
    expect(DashboardMedium.scale).toBe(1);
  });

  it("keeps Small/Big relative to Medium and separate from weight", () => {
    expect(getFontScale("Small")).toBe(0.875);
    expect(getFontScale("Big")).toBe(1.15);

    expect(getFontFamilyName("Inter", "800")).toBe("Inter_700Bold");
    expect(shouldApplyFontWeight("Inter")).toBe(false);
  });
});

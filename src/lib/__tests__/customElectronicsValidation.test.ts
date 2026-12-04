import {
  CUSTOM_ELECTRONICS_HINT,
  CUSTOM_ELECTRONICS_INCOMPLETE_WATTS_MESSAGE,
  CUSTOM_ELECTRONICS_NAME_MESSAGE,
  CUSTOM_ELECTRONICS_WATTS_RANGE_MESSAGE,
  isValidCustomElectronicsName,
  parseExactWatts,
  sanitizeWattSide,
  sanitizeWatts,
  validateCustomElectronics,
} from "@/lib/customElectronicsValidation";

describe("custom electronics validation", () => {
  test("accepts a 3-character and a 30-character name", () => {
    expect(isValidCustomElectronicsName("Fan")).toBe(true);
    expect(isValidCustomElectronicsName("A".repeat(30))).toBe(true);
  });

  test("rejects names outside the 3-30 character limit", () => {
    expect(isValidCustomElectronicsName("Ab")).toBe(false);
    expect(isValidCustomElectronicsName("A".repeat(31))).toBe(false);
  });

  test("requires a leading letter and allowed characters", () => {
    expect(isValidCustomElectronicsName("1Fan")).toBe(false);
    expect(isValidCustomElectronicsName("Electric Fan")).toBe(true);
    expect(isValidCustomElectronicsName("Fan (Large)")).toBe(false);
  });

  test("trims names before checking length", () => {
    expect(isValidCustomElectronicsName("  Fan  ")).toBe(true);
  });

  test("parses exact watts, optional W; rejects ranges/out-of-range", () => {
    expect(parseExactWatts("15")).toBe(15);
    expect(parseExactWatts("15.5W")).toBe(15.5);
    expect(parseExactWatts("20-20")).toBe(null);
    expect(parseExactWatts("25-15")).toBe(null);
    expect(parseExactWatts("0")).toBe(null);
    expect(parseExactWatts("757")).toBe(null);
    expect(parseExactWatts("600")).toBe(600);
  });

  test("sanitizes exact watts draft", () => {
    expect(sanitizeWatts("15.25")).toBe("15.25");
    expect(sanitizeWatts("")).toBe("");
    expect(sanitizeWatts("15.255")).toBe(null);
    expect(sanitizeWatts("757")).toBe("757");
    expect(sanitizeWatts("1000")).toBe("1000");
    expect(sanitizeWatts("10000")).toBe(null);
    expect(sanitizeWatts("15W")).toBe("15");
    expect(sanitizeWattSide("12")).toBe("12");
  });

  test("reports empty name and empty wattage requirements", () => {
    expect(validateCustomElectronics("", "")).toMatchObject({
      valid: false,
      message: "Electronics name is required.",
    });
    expect(validateCustomElectronics("Fan", "")).toMatchObject({
      valid: false,
      message: "Exact watts are required.",
    });
  });

  test("reports invalid names and incomplete wattages", () => {
    expect(validateCustomElectronics("Ab", "15")).toMatchObject({
      valid: false,
      message: CUSTOM_ELECTRONICS_NAME_MESSAGE,
    });
    expect(validateCustomElectronics("Fan", "15-")).toMatchObject({
      valid: false,
      message: CUSTOM_ELECTRONICS_INCOMPLETE_WATTS_MESSAGE,
    });
    expect(validateCustomElectronics("Fan", "15.255")).toMatchObject({
      valid: false,
      message: CUSTOM_ELECTRONICS_INCOMPLETE_WATTS_MESSAGE,
    });
  });

  test("reports out-of-range wattages; no min/max interval", () => {
    expect(validateCustomElectronics("Fan", "0")).toMatchObject({
      valid: false,
      message: CUSTOM_ELECTRONICS_WATTS_RANGE_MESSAGE,
    });
    expect(validateCustomElectronics("Fan", "757")).toMatchObject({
      valid: false,
      message: CUSTOM_ELECTRONICS_WATTS_RANGE_MESSAGE,
    });
  });

  test("accepts a complete valid exact-watts form", () => {
    expect(validateCustomElectronics("Electric Fan", "15")).toMatchObject({
      nameValid: true,
      wattsValid: true,
      valid: true,
      message: null,
      watts: 15,
    });
  });

  test("exports the default hint", () => {
    expect(CUSTOM_ELECTRONICS_HINT).toContain("3–30");
    expect(CUSTOM_ELECTRONICS_HINT).toContain("exact watts");
  });
});

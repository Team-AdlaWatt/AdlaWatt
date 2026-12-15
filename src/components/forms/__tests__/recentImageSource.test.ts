import { CATALOG_IMAGES, GIVEN_CATALOG } from "@/constants/electronicsCatalog";
import { recentImageSourceFor } from "@/components/forms/recentImageSource";

const fallback = require("@/assets/images/adlawatt-icon.png") as number;

describe("recentImageSourceFor", () => {
  test("catalog recent electronics use bundled CATALOG_IMAGES even when image_url is null", () => {
    const key = GIVEN_CATALOG[0].key;

    expect(recentImageSourceFor({
      type: "given",
      catalogKey: key,
      imageUrl: null,
    }, fallback)).toBe(CATALOG_IMAGES[key]);
  });

  test("catalog recent electronics do not let saved image_url shadow bundled catalog image", () => {
    const key = GIVEN_CATALOG[0].key;

    expect(recentImageSourceFor({
      type: "given",
      catalogKey: key,
      imageUrl: "https://example.invalid/old-default.png",
    }, fallback)).toBe(CATALOG_IMAGES[key]);
  });

  test("detected custom recent electronics use trimmed saved public image_url", () => {
    expect(recentImageSourceFor({
      type: "custom",
      imageUrl: " https://example.test/photo.jpg ",
    }, fallback)).toEqual({ uri: "https://example.test/photo.jpg" });
  });

  test("empty / whitespace / null image falls back safely", () => {
    expect(recentImageSourceFor({ type: "custom", imageUrl: null }, fallback)).toBe(fallback);
    expect(recentImageSourceFor({ type: "custom", imageUrl: "" }, fallback)).toBe(fallback);
    expect(recentImageSourceFor({ type: "custom", imageUrl: "   " }, fallback)).toBe(fallback);
    expect(recentImageSourceFor({ type: "custom", imageUrl: "x" }, fallback)).toEqual({ uri: "x" });
  });

  test("unknown catalog key uses saved image or fallback, never catalog undefined", () => {
    expect(recentImageSourceFor({
      type: "given",
      catalogKey: "does-not-exist",
      imageUrl: null,
    }, fallback)).toBe(fallback);
    expect(recentImageSourceFor({
      type: "given",
      catalogKey: "does-not-exist",
      imageUrl: "https://example.test/custom.jpg",
    }, fallback)).toEqual({ uri: "https://example.test/custom.jpg" });
  });
});

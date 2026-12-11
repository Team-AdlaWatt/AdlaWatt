import type { ImageSourcePropType } from "react-native";

import { CATALOG_IMAGES } from "@/constants/electronicsCatalog";

export type RecentImageFields = {
  type?: string | null;
  catalogKey?: string | null;
  imageUrl?: string | null;
};

export const recentImageSourceFor = (
  item: RecentImageFields,
  fallback: ImageSourcePropType,
): ImageSourcePropType => {
  const imageUrl =
    typeof item.imageUrl === "string" ? item.imageUrl.trim() : "";

  if (item.type === "given" && item.catalogKey) {
    const catalogImage = CATALOG_IMAGES[item.catalogKey];
    if (catalogImage) return catalogImage;
  }

  if (imageUrl) return { uri: imageUrl };
  return fallback;
};

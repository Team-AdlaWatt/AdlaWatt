import { Image } from "expo-image";

import { supabase } from "@/lib/supabase";

// ============================================================
// ELECTRONICS PHOTO SERVICE
// ============================================================
//
// Custom electronics photos live in the public
// `electronics-images` bucket under <user_id>/ filenames, so
// box/list images load via plain public URLs. Filenames are
// client-generated (uuid-style), so an upload never depends
// on the row existing first: Add uploads, then inserts the
// row with image_url; replace uploads the new object, swaps
// the row, then deletes the old object best-effort.
// ============================================================

const BUCKET = "electronics-images";
const LEGACY_BUCKET = "appliance-images";

const prefetchedPhotoUrls = new Set<string>();

export function prefetchElectronicsPhotos(
  urls: (string | null | undefined)[],
): void {
  const fresh = urls.filter(
    (url): url is string =>
      typeof url === "string" &&
      url.length > 0 &&
      !prefetchedPhotoUrls.has(url),
  );

  if (fresh.length === 0) {
    return;
  }

  for (const url of fresh) {
    prefetchedPhotoUrls.add(url);
  }

  const clear = () => {
    for (const url of fresh) {
      prefetchedPhotoUrls.delete(url);
    }
  };

  void Image.prefetch(fresh, "memory-disk")
    .then((ok) => {
      if (!ok) {
        clear();
      }
    })
    .catch(clear);
}

const randomFileId = (): string =>
  `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;

const extensionForMimeType = (
  mimeType?: string,
): { extension: string; contentType: string } => {
  if (mimeType === "image/png") {
    return { extension: "png", contentType: "image/png" };
  }

  return { extension: "jpg", contentType: "image/jpeg" };
};

const isNetworkMessage = (message: string): boolean => {
  const lower = message.toLowerCase();

  return (
    lower.includes("fetch") ||
    lower.includes("network") ||
    lower.includes("offline") ||
    lower.includes("timeout") ||
    lower.includes("unreachable")
  );
};

// Public URL → bucket + bucket-relative path (<user_id>/<file>).
// Null when the URL is not one of ours (e.g. a remote
// placeholder): deletion is a no-op in that case.
const pathForPublicUrl = (url: string): { bucket: string; path: string } | null => {
  for (const bucket of [BUCKET, LEGACY_BUCKET]) {
    const marker = `/${bucket}/`;
    const index = url.indexOf(marker);
    if (index < 0) continue;

    const rawPath = url
      .slice(index + marker.length)
      .split("?")[0];

    return rawPath ? { bucket, path: decodeURIComponent(rawPath) } : null;
  }

  return null;
};

const resolvedPhotoUrlCache = new Map<string, string>();

// Resolves a stored electronics photo URL for display.
// Public URLs are returned as-is; if the object is in a private
// bucket we fall back to a signed URL.
export async function resolveElectronicsPhotoUrl(
  url: string | null | undefined,
): Promise<string | null> {
  if (typeof url !== "string" || url.length === 0) {
    return null;
  }

  const cached = resolvedPhotoUrlCache.get(url);
  if (cached) {
    return cached;
  }

  const source = pathForPublicUrl(url);
  if (!source) {
    return url;
  }

  try {
    const { data, error } = await supabase.storage
      .from(source.bucket)
      .createSignedUrl(source.path, 60 * 60);

    if (!error && data?.signedUrl) {
      resolvedPhotoUrlCache.set(url, data.signedUrl);
      return data.signedUrl;
    }
  } catch {
    // fall back to the original URL
  }

  return url;
};

const isBucketNotFound = (message: string): boolean =>
  message.toLowerCase().includes("bucket not found");

export async function uploadElectronicsPhoto(
  userId: string,
  localUri: string,
  mimeType?: string,
) {
  try {
    if (!userId) {
      return {
        success: false,
        error: "You must be signed in to add a photo.",
      };
    }

    const { extension, contentType } =
      extensionForMimeType(mimeType);

    const path = `${userId}/${randomFileId()}.${extension}`;

    const response = await fetch(localUri);
    const blob = await response.blob();

    let bucket = BUCKET;
    const uploadToBucket = (targetBucket: string) =>
      supabase.storage
        .from(targetBucket)
        .upload(path, blob, {
          contentType,
          upsert: false,
        });

    let { error } = await uploadToBucket(bucket);
    if (error && isBucketNotFound(error.message)) {
      // Older production projects may not have completed appliance-images -> electronics-images.
      bucket = LEGACY_BUCKET;
      const retry = await uploadToBucket(bucket);
      error = retry.error;
    }

    if (error) {
      if (isNetworkMessage(error.message)) {
        return {
          success: false,
          error: "No connection. Check your internet and try again.",
        };
      }

      return {
        success: false,
        error: "Unable to upload that photo. Please try again.",
      };
    }

    const { data } = supabase.storage
      .from(bucket)
      .getPublicUrl(path);

    if (!data?.publicUrl) {
      return {
        success: false,
        error: "Unable to upload that photo. Please try again.",
      };
    }

    return { success: true, url: data.publicUrl };
  } catch {
    return {
      success: false,
      error: "Unable to upload that photo. Please try again.",
    };
  }
}

export async function deleteElectronicsPhotoByUrl(
  url: string,
) {
  try {
    const source = pathForPublicUrl(url);

    if (!source) {
      return { success: true };
    }

    const { error } = await supabase.storage
      .from(source.bucket)
      .remove([source.path]);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Unable to delete that photo.",
    };
  }
}

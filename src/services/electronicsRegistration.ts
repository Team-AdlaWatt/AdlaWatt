import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { uploadElectronicsPhoto } from "@/services/electronicsPhotoService";
import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";

// ============================================================
// SHARED MANDATORY-REGISTER -> `public.electronics`
//
// ONE registration function used by BOTH the actual detected
// `MandatoryRegisterPanel` (electronics screen) AND the temporary
// demo `TemporaryDemoCard`. SAME `onSubmit -> registerElectronics`.
//
// Columns (public.electronics): user_id, electronics_name, type,
// catalog_key, watts numeric(6,2) NOT NULL 1..720, area text,
// image_url, selection, archive, app_id, created_at, date_created.
// `electronics_name btrim 1..120`, type 'given'|'custom',
// `electronics_watts_check watts>0 AND <=720`.
// ============================================================

// NOTE: we no longer upload a bundled `adlawatt-icon` into
// `image_url`. Catalog rows resolve their image from
// `CATALOG_IMAGES[catalog_key]`; custom rows use `image_url`
// (user photo) ?? app `CATALOG_IMAGES["default"]`.

async function uploadAndAttachCustomImage(
  userId: string,
  appId: string,
  imageUri: string,
  imageMimeType?: string,
): Promise<void> {
  try {
    const upload = await uploadElectronicsPhoto(
      userId,
      imageUri,
      imageMimeType,
    );

    if (!upload.success || !upload.url) {
      console.warn("Custom electronics image upload skipped", upload.error);
      return;
    }

    const { error } = await supabase
      .from("electronics")
      .update({ image_url: upload.url })
      .eq("user_id", userId)
      .eq("app_id", appId)
      .eq("type", "custom");

    if (error) {
      console.warn("Custom electronics image_url update failed", error.message);
    }
  } catch (error) {
    console.warn(
      "Custom electronics image update failed",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function registerElectronics(payload: MandatoryRegisterPayload): Promise<void> {
  const user = await getAuthenticatedUserSafe();
  if (!user) throw new Error("You must be signed in to register electronics.");

  // strict already enforced by panel; clamp defensively for DB constraints.
  const name = payload.name.trim().slice(0, 120);
  const watts = Math.max(0.01, Math.min(720, Number(payload.watts) || 0));
  const area = (payload.area ?? "").trim() || null;

  // Catalog electronics use the bundled per-catalog image
  // (CATALOG_IMAGES[catalog_key]) on screen; never inject a
  // default `adlawatt-icon` into `image_url` (it would shadow
  // the catalog image). `image_url` = user-chosen photo ?? NULL.
  let error: { message: string } | null = null;

  const isRecentSource =
    payload.source === "recent" && !!payload.recentId;
  const isGivenSource = payload.source === "catalog";

  if (isRecentSource) {
    // RECENT re-add (custom + catalog): re-select; never null `image_url`.
    const recentId = payload.recentId!;
    const result = await supabase
      .from("electronics")
      .update({
        selection: true,
        archive: false,
      })
      .eq("user_id", user.id)
      .eq("app_id", recentId);
    error = result.error;
  } else if (isGivenSource && payload.catalogKey) {
    // `type='given'`, read-only catalog info -> `electronics`.
    const result = await supabase.from("electronics").upsert(
      {
        user_id: user.id,
        electronics_name: name,
        type: "given",
        catalog_key: payload.catalogKey,
        watts,
        area,
        image_url: null,
        selection: true,
      },
      { onConflict: "user_id,catalog_key" },
    );
    error = result.error;
  } else {
    // `type='custom'` detected / typed electronics.
    const result = await supabase
      .from("electronics")
      .insert({
        user_id: user.id,
        electronics_name: name,
        type: "custom",
        watts,
        area,
        image_url: null,
        selection: true,
        archive: false,
        catalog_key: null,
      })
      .select("app_id")
      .single();
    error = result.error;

    if (!error && result.data?.app_id && payload.imageUri) {
      void uploadAndAttachCustomImage(
        user.id,
        result.data.app_id,
        payload.imageUri,
        payload.imageMimeType ?? undefined,
      );
    }
  }

  if (error) throw new Error(error.message);
}

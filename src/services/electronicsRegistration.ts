import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { uploadElectronicsPhoto } from "@/services/electronicsPhotoService";
import { CUSTOM_AREA } from "@/constants/electronicsCatalog";
import type { MandatoryRegisterPayload } from "@/components/forms/MandatoryRegisterPanel";
import { roundWatts } from "@/utils/formatWatts";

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

export async function registerElectronics(payload: MandatoryRegisterPayload): Promise<void> {
  const user = await getAuthenticatedUserSafe();
  if (!user) throw new Error("You must be signed in to register electronics.");

  // Strict already enforced by panel; clamp + normalize to 2 decimals for DB.
  const name = payload.name.trim().slice(0, 120);
  const watts = Math.min(720, Math.max(1, roundWatts(payload.watts)));

  // No user-entered area: custom rows are always "Custom"; catalog
  // rows keep their catalog area; recent rows are only re-selected
  // and never rewrite `area`.
  const area =
    payload.source === "catalog"
      ? (payload.area ?? "").trim() || null
      : payload.source === "recent"
        ? null
        : CUSTOM_AREA;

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
    let imageUrl: string | null = null;

    if (payload.imageUri) {
      const upload = await uploadElectronicsPhoto(
        user.id,
        payload.imageUri,
        payload.imageMimeType ?? undefined,
      );

      if (!upload.success || !upload.url) {
        throw new Error(
          `Photo upload failed. Electronics was not saved. ${
            upload.error ?? "Please try again."
          }`,
        );
      }

      imageUrl = upload.url;
    }

    const result = await supabase
      .from("electronics")
      .insert({
        user_id: user.id,
        electronics_name: name,
        type: "custom",
        watts,
        area,
        image_url: imageUrl,
        selection: true,
        archive: false,
        catalog_key: null,
      })
      .select("app_id")
      .single();
    error = result.error;
  }

  if (error) throw new Error(error.message);
}

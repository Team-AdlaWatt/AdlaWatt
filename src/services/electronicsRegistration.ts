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

// Resolve bundled `adlawatt-icon` for default `image_url`.
async function resolveDefaultIconUri(): Promise<string | null> {
  try {
    const { Asset } = await import("expo-asset");
    const asset = Asset.fromModule(require("@/assets/images/adlawatt-icon.png"));
    await asset.downloadAsync();
    return asset.localUri ?? asset.uri ?? null;
  } catch {
    return null;
  }
}

export async function registerElectronics(payload: MandatoryRegisterPayload): Promise<void> {
  const user = await getAuthenticatedUserSafe();
  if (!user) throw new Error("You must be signed in to register electronics.");

  // strict already enforced by panel; clamp defensively for DB constraints.
  const name = payload.name.trim().slice(0, 120);
  const watts = Math.max(0.01, Math.min(720, Number(payload.watts) || 0));
  const area = (payload.area ?? "").trim() || null;

  // Upload chosen image; else default `adlawatt-icon`, uploaded to `image_url`.
  let imageUrl: string | null = null;
  const localUri = payload.imageUri ?? (await resolveDefaultIconUri());
  if (localUri) {
    const upload = await uploadElectronicsPhoto(user.id, localUri, payload.imageMimeType ?? undefined);
    if (upload.success && upload.url) imageUrl = upload.url;
  }

  let error: { message: string } | null = null;

  if (payload.source === "catalog" && payload.catalogKey) {
    // `type='given'`, read-only catalog info -> `electronics`.
    const result = await supabase.from("electronics").upsert(
      {
        user_id: user.id,
        electronics_name: name,
        type: "given",
        catalog_key: payload.catalogKey,
        watts,
        area,
        image_url: imageUrl,
        selection: true,
      },
      { onConflict: "user_id,catalog_key" },
    );
    error = result.error;
  } else {
    // `type='custom'` detected / typed electronics.
    const result = await supabase.from("electronics").insert({
      user_id: user.id,
      electronics_name: name,
      type: "custom",
      watts,
      area,
      image_url: imageUrl,
      selection: true,
    });
    error = result.error;
  }

  if (error) throw new Error(error.message);
}

import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import type { RecentElectronic } from "@/components/forms/MandatoryRegisterPanel";

// ============================================================
// RECENT ELECTRONICS
//
// Reads back previously registered electronics for the current
// user from `public.electronics` (no re-entry needed). Newest
// first. Non-archived only. Includes catalog ('given') + custom.
// No secrets; uses normal user-scoped Supabase + RLS.
// ============================================================

export const RECENT_ELECTRONICS_LIMIT = 20;

type ElectronicsRow = {
  id?: string | null;
  app_id?: string | null;
  electronics_name?: string | null;
  type?: string | null;
  catalog_key?: string | null;
  watts?: number | string | null;
  area?: string | null;
  image_url?: string | null;
  date_created?: string | null;
  created_at?: string | null;
};

function toFiniteWatts(v: unknown): number {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/W$/i, "").trim());
  return Number.isFinite(n) ? n : 0;
}

export async function getRecentElectronics(
  limit: number = RECENT_ELECTRONICS_LIMIT,
): Promise<RecentElectronic[]> {
  const user = await getAuthenticatedUserSafe();
  if (!user) return [];

  const { data, error } = await supabase
    .from("electronics")
    .select(
      "app_id, electronics_name, type, catalog_key, watts, area, image_url, date_created, created_at, archive, selection",
    )
    .eq("user_id", user.id)
    .eq("archive", false)
    .order("date_created", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as ElectronicsRow[];

  return rows
    .map((row): RecentElectronic | null => {
      const rawId = row.app_id ?? row.id ?? "";
      const id = typeof rawId === "string" ? rawId.trim() : String(rawId).trim();
      const name = (row.electronics_name ?? "").trim();
      const watts = toFiniteWatts(row.watts);
      if (!id || !name || watts <= 0) return null;
      const imageUrl = typeof row.image_url === "string" && row.image_url.trim()
        ? row.image_url.trim()
        : null;
      return {
        id,
        name,
        watts,
        area: (row.area ?? "").trim(),
        imageUrl,
        type: typeof row.type === "string" ? row.type.trim() : null,
        catalogKey: typeof row.catalog_key === "string" && row.catalog_key.trim() ? row.catalog_key.trim() : null,
        dateCreated: row.date_created ?? null,
        createdAt: row.created_at ?? null,
      };
    })
    .filter((x): x is RecentElectronic => x !== null);
}

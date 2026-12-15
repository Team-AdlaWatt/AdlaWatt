import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";

import {
  GIVEN_CATALOG,
  resolveRow,
  levelFromWatts,
  type ElectronicsRow,
  type ResolvedElectronics,
} from "@/constants/electronicsCatalog";

// v5 schema select: user picks only. Catalog wattage/area
// come from GIVEN_CATALOG in code, never from these columns.
// Both givens and customs carry exact `watts` (numeric); no min/max.
const COLUMNS =
  "app_id, electronics_name, type, catalog_key, watts, selection, archive, user_id, image_url, area";

type DbRow = Record<string, unknown>;

const toElectronicsRow = (row: DbRow): ElectronicsRow => ({
  app_id: String(row.app_id ?? ""),
  electronics_name: String(row.electronics_name ?? ""),
  type:
    typeof row.type === "string" ? row.type : null,
  catalog_key:
    typeof row.catalog_key === "string"
      ? row.catalog_key
      : null,
  watts:
    row.watts === null || row.watts === undefined
      ? null
      : (row.watts as number | string),
  selection:
    typeof row.selection === "boolean"
      ? row.selection
      : null,
  archive:
    typeof row.archive === "boolean"
      ? row.archive
      : null,
  user_id:
    typeof row.user_id === "string"
      ? row.user_id
      : null,
  image_url:
    typeof row.image_url === "string"
      ? row.image_url
      : null,
  area:
    typeof row.area === "string"
      ? row.area
      : null,
});

// Whole list for the modal: full catalog + user's customs.
// Catalog selected state comes from DB picks by catalog_key.
export function buildDisplayElectronics(
  rows: ElectronicsRow[],
): ResolvedElectronics[] {
  const pickedKeys = new Set(
    rows
      .filter((row) => row.catalog_key)
      .map((row) => row.catalog_key as string),
  );
  const pickedNames = new Set(
    rows.map((row) =>
      row.electronics_name.trim().toLowerCase(),
    ),
  );

  const catalog: ResolvedElectronics[] = GIVEN_CATALOG.map(
    (item) => {
      const picked =
        pickedKeys.has(item.key) ||
        pickedNames.has(
          item.name.trim().toLowerCase(),
        );
      const match = rows.find(
        (row) =>
          row.catalog_key === item.key ||
          row.electronics_name.trim().toLowerCase() ===
            item.name.trim().toLowerCase(),
      );

      return {
        id: item.key,
        name: item.name,
        source: "catalog" as const,
        watts: item.watts,
        display: item.display,
        area: item.uiArea,
        level: levelFromWatts(item.watts),
        selected: match ? (match.selection ?? picked) : picked,
        appId: match?.app_id ?? null,
      };
    },
  );

  const customs = rows
    .filter((row) => {
      if (row.type === "custom") {
        return true;
      }

      // Defensive: rows without catalog_key that are not
      // givens and whose name is not in the catalog.
      if (!row.catalog_key && row.type !== "given") {
        const name = row.electronics_name
          .trim()
          .toLowerCase();
        return !GIVEN_CATALOG.some(
          (item) =>
            item.name.trim().toLowerCase() === name,
        );
      }

      return false;
    })
    .map(resolveRow)
    .filter(
      (item): item is ResolvedElectronics => item !== null,
    );

  return [...catalog, ...customs];
}

const fetchRows = async (): Promise<ElectronicsRow[]> => {
  const user = await getAuthenticatedUserSafe();

  if (!user) {
    return [];
  }

  const { data, error } = await supabase
    .from("electronics")
    .select(COLUMNS)
    .eq("user_id", user.id);

  if (error) {
    throw error;
  }

  return ((data ?? []) as DbRow[]).map(toElectronicsRow);
};

// Modal list: catalog + customs with selection state.
export async function loadElectronics(): Promise<
  ResolvedElectronics[]
> {
  return buildDisplayElectronics(await fetchRows());
}

// Readers: only currently selected (catalog picks +
// selected customs). Selection is the source of truth for
// both catalog/given and custom electronics.
export async function fetchSelectedElectronics(): Promise<
  ResolvedElectronics[]
> {
  const rows = await fetchRows();

  return rows
    .filter((row) => row.selection === true)
    .map(resolveRow)
    .filter(
      (item): item is ResolvedElectronics => item !== null,
    );
}

// Zero-load auto-clear: the outlet reads nothing, so every
// plugged row is unselected. Rows stay in the table
// (`archive = false`) and remain available in Recent.
export async function clearSelectedElectronics(): Promise<boolean> {
  const user = await getAuthenticatedUserSafe();

  if (!user) {
    return false;
  }

  const { error } = await supabase
    .from("electronics")
    .update({ selection: false })
    .eq("user_id", user.id)
    .eq("selection", true);

  return !error;
}

// Second-load verification answered "No": the rise belongs to
// the FIRST registered (earliest created, still selected)
// electronics, so its detected watts grow by the extra amount.
// Cumulative across repeated rises. Watts clamp to the DB
// check range (1..720). Returns false when there is no selected
// row to add to or the update fails.
export async function addWattsToFirstSelectedElectronics(
  deltaW: number,
): Promise<boolean> {
  const user = await getAuthenticatedUserSafe();

  if (!user) {
    return false;
  }

  const delta =
    typeof deltaW === "number" && Number.isFinite(deltaW)
      ? Math.round(deltaW * 100) / 100
      : 0;

  if (delta <= 0) {
    return false;
  }

  const { data, error } = await supabase
    .from("electronics")
    .select("app_id, watts")
    .eq("user_id", user.id)
    .eq("selection", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return false;
  }

  const current =
    typeof data.watts === "number" && Number.isFinite(data.watts)
      ? data.watts
      : Number(data.watts);

  if (!Number.isFinite(current)) {
    return false;
  }

  const nextWatts = Math.min(
    720,
    Math.max(1, Math.round((current + delta) * 100) / 100),
  );

  const { error: updateError } = await supabase
    .from("electronics")
    .update({ watts: nextWatts })
    .eq("user_id", user.id)
    .eq("app_id", data.app_id);

  return !updateError;
}

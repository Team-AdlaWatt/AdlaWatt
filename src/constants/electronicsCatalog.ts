// ============================================================
// ELECTRONICS CATALOG (code copy of SQL §7 inserts)
// ============================================================
//
// Single source for predefined electronics. Readers
// (MandatoryRegisterPanel, ElectronicsModal, electronics
// screen, recommendations, notifications) import from here —
// never from a component file. Exact `watts`, no min/max.
// Keys are namespaced catalog: and must never be renamed
// after release (DB rows reference them).
// ============================================================

export type CatalogItem = {
  key: string;
  name: string;
  /** Exact wattage; no min/max range. */
  watts: number;
  display: string;
  uiArea: string;
};

export const catalogDisplay = (
  watts: number,
): string => `${watts}W`;

// Exact `watts` uses previous conservative `wattMax`;
// not measured runtime draw. Preserve keys/names/images.
export const GIVEN_CATALOG: CatalogItem[] = [
  // General
  { key: "catalog:general:led-light-bulb", name: "LED Light Bulb", watts: 18, display: catalogDisplay(18), uiArea: "General" },
  { key: "catalog:general:stand-fan", name: "Stand Fan", watts: 75, display: catalogDisplay(75), uiArea: "General" },
  { key: "catalog:general:exhaust-fan", name: "Exhaust Fan", watts: 45, display: catalogDisplay(45), uiArea: "General" },
  { key: "catalog:general:wifi-router", name: "Wi-Fi Router", watts: 20, display: catalogDisplay(20), uiArea: "General" },
  { key: "catalog:general:smartphone-fast-charger", name: "Smartphone Fast Charger", watts: 33, display: catalogDisplay(33), uiArea: "General" },
  { key: "catalog:general:rechargeable-emergency-light", name: "Rechargeable Emergency Light", watts: 15, display: catalogDisplay(15), uiArea: "General" },
  // Living Area
  { key: "catalog:living:led-smart-tv", name: "LED Smart TV (32 to 43 inch)", watts: 80, display: catalogDisplay(80), uiArea: "Living Area" },
  { key: "catalog:living:digital-tv-set-top-box", name: "Digital TV Set-Top Box", watts: 15, display: catalogDisplay(15), uiArea: "Living Area" },
  { key: "catalog:living:portable-bluetooth-speaker", name: "Portable Bluetooth Speaker", watts: 20, display: catalogDisplay(20), uiArea: "Living Area" },
  { key: "catalog:living:desk-fan", name: "Desk Fan", watts: 45, display: catalogDisplay(45), uiArea: "Living Area" },
  { key: "catalog:living:mini-led-projector", name: "Mini LED Projector", watts: 80, display: catalogDisplay(80), uiArea: "Living Area" },
  // Bedroom
  { key: "catalog:bedroom:clip-fan", name: "Clip Fan", watts: 40, display: catalogDisplay(40), uiArea: "Bedroom" },
  { key: "catalog:bedroom:rechargeable-handheld-fan", name: "Rechargeable Handheld Fan", watts: 10, display: catalogDisplay(10), uiArea: "Bedroom" },
  { key: "catalog:bedroom:tablet-charger", name: "Tablet Charger", watts: 30, display: catalogDisplay(30), uiArea: "Bedroom" },
  { key: "catalog:bedroom:led-night-light", name: "LED Night Light", watts: 5, display: catalogDisplay(5), uiArea: "Bedroom" },
  { key: "catalog:bedroom:electric-mosquito-swatter", name: "Electric Mosquito Swatter", watts: 5, display: catalogDisplay(5), uiArea: "Bedroom" },
  // Kitchen Area
  { key: "catalog:kitchen:small-inverter-refrigerator", name: "Small Inverter Refrigerator", watts: 120, display: catalogDisplay(120), uiArea: "Kitchen Area" },
  { key: "catalog:kitchen:small-rice-cooker", name: "Small Rice Cooker", watts: 500, display: catalogDisplay(500), uiArea: "Kitchen Area" },
  { key: "catalog:kitchen:mini-electric-multi-cooker", name: "Mini Electric Multi-Cooker", watts: 700, display: catalogDisplay(700), uiArea: "Kitchen Area" },
  { key: "catalog:kitchen:basic-kitchen-blender", name: "Basic Kitchen Blender", watts: 500, display: catalogDisplay(500), uiArea: "Kitchen Area" },
  { key: "catalog:kitchen:tabletop-cold-water-dispenser", name: "Tabletop Cold Water Dispenser", watts: 100, display: catalogDisplay(100), uiArea: "Kitchen Area" },
  { key: "catalog:kitchen:rechargeable-water-dispenser-pump", name: "Rechargeable Water Dispenser Pump", watts: 5, display: catalogDisplay(5), uiArea: "Kitchen Area" },
  // Work/Study Area
  { key: "catalog:work:laptop-charger", name: "Laptop Charger", watts: 65, display: catalogDisplay(65), uiArea: "Work/Study Area" },
  { key: "catalog:work:led-study-desk-lamp", name: "LED Study Desk Lamp", watts: 12, display: catalogDisplay(12), uiArea: "Work/Study Area" },
  { key: "catalog:work:basic-inkjet-printer", name: "Basic Inkjet Printer", watts: 30, display: catalogDisplay(30), uiArea: "Work/Study Area" },
  { key: "catalog:work:power-bank-charger", name: "Power Bank Charger", watts: 30, display: catalogDisplay(30), uiArea: "Work/Study Area" },
  { key: "catalog:work:wireless-earbuds-charging-case", name: "Wireless Earbuds Charging Case", watts: 5, display: catalogDisplay(5), uiArea: "Work/Study Area" },
  // Bathroom Area
  { key: "catalog:bath:twin-tub-washing-machine", name: "Twin-Tub Washing Machine", watts: 400, display: catalogDisplay(400), uiArea: "Bathroom Area" },
  { key: "catalog:bath:rechargeable-hair-clipper", name: "Rechargeable Hair Clipper", watts: 10, display: catalogDisplay(10), uiArea: "Bathroom Area" },
];

export const CATALOG_BY_KEY = new Map(
  GIVEN_CATALOG.map((item) => [item.key, item]),
);

export const CATALOG_BY_NAME = new Map(
  GIVEN_CATALOG.map((item) => [
    item.name.trim().toLowerCase(),
    item,
  ]),
);

export const CUSTOM_AREA = "Custom Electronics";

export type ElectronicsLevel = "low" | "moderate" | "high";

export const levelFromWatts = (
  watts: number,
): ElectronicsLevel =>
  watts <= 240 ? "low" : watts <= 480 ? "moderate" : "high";

export type ElectronicsRow = {
  app_id: string;
  electronics_name: string;
  type?: string | null;
  catalog_key?: string | null;
  /** Exact wattage; no min/max. */
  watts?: number | string | null;
  /** Optional room/area (free text); no min/max. */
  area?: string | null;
  selection?: boolean | null;
  archive?: boolean | null;
  user_id?: string | null;
  image_url?: string | null;
};

export type ResolvedElectronics = {
  id: string;
  name: string;
  source: "catalog" | "custom";
  /** Exact wattage; no min/max. */
  watts: number;
  display: string;
  area: string;
  level: ElectronicsLevel;
  selected: boolean;
  appId?: string | null;
  imageUrl?: string | null;
};

export function resolveRow(
  row: ElectronicsRow,
): ResolvedElectronics | null {
  const catalogKey =
    row.catalog_key?.trim() || null;

  if (row.type === "given" || catalogKey) {
    const byKey = catalogKey
      ? CATALOG_BY_KEY.get(catalogKey)
      : undefined;
    const byName = CATALOG_BY_NAME.get(
      row.electronics_name.trim().toLowerCase(),
    );
    const item = byKey ?? byName;

    if (!item) {
      return null;
    }

    return {
      id: item.key,
      name: item.name,
      source: "catalog",
      watts: item.watts,
      display: item.display,
      area: item.uiArea,
      level: levelFromWatts(item.watts),
      selected: row.selection ?? true,
      appId: row.app_id ?? null,
      // Catalog image comes from CATALOG_IMAGES[key];
      // a stray `image_url` (e.g. old default icon) must
      // not shadow it.
      imageUrl: null,
    };
  }

  const wattsRaw = Number(row.watts);
  const watts =
    Number.isFinite(wattsRaw) && wattsRaw > 0
      ? wattsRaw
      : null;

  if (watts === null) {
    return null;
  }

  return {
    id: String(row.app_id),
    name: row.electronics_name,
    source: "custom",
    watts,
    display: catalogDisplay(watts),
    area: CUSTOM_AREA,
    level: levelFromWatts(watts),
    selected: row.selection ?? false,
    appId: row.app_id ?? null,
    imageUrl:
      typeof row.image_url === "string"
        ? row.image_url
        : null,
  };
}

export const CATALOG_IMAGES: Record<string, number> = {
  default: require("@/assets/images/adlawatt-icon.png"),
  "catalog:general:led-light-bulb": require("@/assets/images/electronics/bulb.png"),
  "catalog:general:stand-fan": require("@/assets/images/electronics/stand-fan.png"),
  "catalog:general:exhaust-fan": require("@/assets/images/electronics/green-exhaust-fan.png"),
  "catalog:general:wifi-router": require("@/assets/images/electronics/router.png"),
  "catalog:general:smartphone-fast-charger": require("@/assets/images/electronics/green-charger.png"),
  "catalog:general:rechargeable-emergency-light": require("@/assets/images/electronics/green-emergency-light.png"),
  "catalog:living:led-smart-tv": require("@/assets/images/electronics/led-tv.png"),
  "catalog:living:digital-tv-set-top-box": require("@/assets/images/electronics/tv-box.png"),
  "catalog:living:portable-bluetooth-speaker": require("@/assets/images/electronics/speaker.png"),
  "catalog:living:mini-led-projector": require("@/assets/images/electronics/mini-projector.png"),
  "catalog:living:desk-fan": require("@/assets/images/electronics/desk-fan.png"),
  "catalog:bedroom:clip-fan": require("@/assets/images/electronics/clip-fan.png"),
  "catalog:bedroom:tablet-charger": require("@/assets/images/electronics/charger.png"),
  "catalog:bedroom:led-night-light": require("@/assets/images/electronics/night-light.png"),
  "catalog:bedroom:electric-mosquito-swatter": require("@/assets/images/electronics/swatter.png"),
  "catalog:bedroom:rechargeable-handheld-fan": require("@/assets/images/electronics/handheld-fan.png"),
  "catalog:kitchen:small-inverter-refrigerator": require("@/assets/images/electronics/refrigerator.png"),
  "catalog:kitchen:small-rice-cooker": require("@/assets/images/electronics/rice-cooker.png"),
  "catalog:kitchen:mini-electric-multi-cooker": require("@/assets/images/electronics/multi-cooker.png"),
  "catalog:kitchen:basic-kitchen-blender": require("@/assets/images/electronics/blender.png"),
  "catalog:kitchen:tabletop-cold-water-dispenser": require("@/assets/images/electronics/water-dispenser.png"),
  "catalog:kitchen:rechargeable-water-dispenser-pump": require("@/assets/images/electronics/water-dispenser-pump.png"),
  "catalog:work:laptop-charger": require("@/assets/images/electronics/laptop-charger.png"),
  "catalog:work:led-study-desk-lamp": require("@/assets/images/electronics/desk-lamp.png"),
  "catalog:work:basic-inkjet-printer": require("@/assets/images/electronics/printer.png"),
  "catalog:work:power-bank-charger": require("@/assets/images/electronics/power-bank-charger.png"),
  "catalog:work:wireless-earbuds-charging-case": require("@/assets/images/electronics/earbuds-charging-case.png"),
  "catalog:bath:twin-tub-washing-machine": require("@/assets/images/electronics/washing-machine.png"),
  "catalog:bath:rechargeable-hair-clipper": require("@/assets/images/electronics/hair-clipper.png"),
};

// Aliases for callers that use the new naming.
export const GIVEN_ELECTRONICS = GIVEN_CATALOG;
export const ELECTRONICS_BY_KEY = CATALOG_BY_KEY;
export const ELECTRONICS_BY_NAME = CATALOG_BY_NAME;

# Missing Database Columns for Prototype UI

Source of truth: `adlawatt_prototype.html` (UI prototype)
Compared against:
- `public.monitoring` (`src/services/monitoringColumns.json`, schema v7)
- `public.electronics` (`src/services/electronicsService.ts`)

This document lists only what the prototype displays. It separates columns that
are genuinely missing from values that can be derived in the app or come from
configuration/other sources. No schema changes are included here.

---

## 1. Monitoring - genuinely missing

| Column | Type | Prototype usage | Notes |
|---|---|---|---|
| `INA219 Load Side output voltage` | numeric | AC Load card, Live System Flow load node | AC output voltage. Not in the current monitoring row. |
| `INA219 Load Side output current` | numeric | AC Load card | AC load current. |
| `inverter_status` | text (`On` / `Off` / `Fault`) | Live System Flow inverter node, inverter guidance | App cannot currently know inverter state. |
| `inverter_output_w` | numeric | Live System Flow inverter node, headroom | Inverter output watts. |
| `inverter_idle_w` | numeric | Headroom / true net load | Inverter self-consumption. |
| `INA219 Battery current` | numeric | Battery card current | Optional: derivable as `W / V`, but not directly stored. |
| `peak_sun_hours` | numeric | Analytics solar summary | Currently forecast-derived, not stored per reading. |

---

## 2. Electronics - genuinely missing

| Column | Type | Prototype usage | Notes |
|---|---|---|---|
| `area` | text | Appliance area/room label | Current app derives area from catalog `uiArea`; customs always use `Custom Electronics`. A real per-row area needs a column. |
| `is_plugged` | boolean | "Currently plugged in" list | App infers "selected", not actual plugged state. |
| `plugged_at` | timestamptz | Plug duration/state | Needed for "plugged in since" behavior. |
| `actual_wattage` | numeric | Detected vs rated watts | Measured/detected draw per appliance. |
| `detected_watts` | numeric | Detected load delta | Could alias `actual_wattage`; kept separate if both rated and measured are shown. |
| `exact_wattage` | numeric | Single wattage display | DB stores `wattage_min`/`wattage_max`; prototype shows one value. |

`image_url` already exists and is sufficient for appliance imagery.

---

## 3. Derivable - no schema change needed

These prototype values can be computed from existing columns or existing
services:

| Prototype value | Source |
|---|---|
| PV output watts | `solar_voltage * solar_current` |
| Battery current | `watt_hours` / `voltage` (or `current_load` / `voltage`) |
| Battery runtime | `INA219 Load battery time remaining` + existing ETR service |
| Energy collected / used | `cumulative_energy_input_wh`, `cumulative_energy_output_wh` |
| Peak output / peak load | Aggregation over `solar_input` / `current_load` history |
| Charge start | First `Charging` reading in the analytics range |
| Battery activity durations | `battery_status` history aggregation |
| Safe cap / headroom / cutoff | Existing `systemFlow` + `batteryEnergy` + `batteryProtection` services |
| System advisories | Existing `deriveSystemAdvisories` |

Note: `cumulative_energy_input_wh` and `cumulative_energy_output_wh` already
exist in the database but are intentionally excluded from the current UI model.

---

## 4. Config / other sources - not database columns

| Prototype value | Source |
|---|---|
| Battery bank capacity | App config / constants |
| Inverter max rating | App config / constants |
| Cutoff reserve | App config / constants |
| Weather and forecast | OpenWeather/forecast services |
| Recent activity | Activity log service / table |
| Demo scenario values | Prototype simulator only; not ported |

---

## 5. Summary

- **Monitoring:** 7 proposed columns (2 required for AC Load, 3 for inverter/flow, 2 optional/derived).
- **Electronics:** 6 proposed columns (area, plug state, plug timestamp, actual/detected watts, exact wattage).
- Everything else the prototype shows is either derivable from current data,
  configuration, weather services, or the activity log.

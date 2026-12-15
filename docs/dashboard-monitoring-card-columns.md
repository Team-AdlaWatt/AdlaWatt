# Dashboard Monitoring Cards — UI ↔ Database Column Map

> Source screens/components: `src/app/dashboard/index.tsx`,
> `src/components/dashboard/{ScreenHeaderCard,DeviceOfflineCard,PvCard,BatteryStatusCard,AcLoadCard,PowerHeadroomCard,BatteryProtectionPanels,SystemAdvisoryBanner,WeatherCard,ActivityCard}.tsx`
> (title card `src/components/layout/ScreenHeaderCard.tsx`).
>
> Schema source: **live `public.monitoring`** + repo migrations, app contract
> `src/services/monitoringSchema.ts`, normalization `src/services/monitoringService.ts`,
> derived `src/services/systemFlow.ts`, `src/services/batteryEnergy.ts`,
> `src/constants/battery.ts`, formatting `src/utils/monitoringDisplay.ts`.
>
> Analytics/history table `public.monitoring_history` is **separate** (see §D).

---

## Canonical mapping (already in code)

- **Live `public.monitoring` raw column** → normalized app **`MonitoringData`** field
  via `MONITORING_RAW_TO_UI`, selected with `MONITORING_SELECT`, `MONITORING_COLUMNS`,
  `monitoringColumns.json`, `monitoringService`, rendered `formatMetric`,
  supplied by `MonitoringContext` (`monitoring`, `deviceOnline`, `stale`, `dbReadingFresh`, `cachedAt`, `refresh`).
- **`monitoring_history`** snapshot is a different table for analytics.
- **`electronics` is NOT `monitoring`.** **`weather`/`forecast`** weather API, **`activity_logs`**, **`notifications`**, **`users`**, **`components`** separate.
- `formatMetric` / `m()` render **`—`** for null/non-finite.
- **`public.monitoring` has no `area`, no `current_load`/`battery_level` raw snake_case, no `battery_temperature`, no humidity.**

---

## A. Raw `monitoring` → normalized UI (`MONITORING_RAW_TO_UI`)

| # | UI field | Live raw column | Notes |
|---|----------|-----------------|-------|
| 1 | `battery_level` | `INA226 Voltage Percentage` | `%`, integer |
| 2 | `battery_status` | `INA226 Load Battery status` | `Charging` / `Discharging` / `Pass-Through` / `Idle` / `Reading Error` |
| 3 | `time_remaining` | `INA226 Load battery time remaining` | `text`, e.g. `0h 00m` |
| 4 | `solar_input` | `INA226 Solar Side input` | PV power **W** |
| 5 | `solar_timer` | `INA226 Solar Side timer` | `interval` |
| 6 | `solar_voltage` | `INA226 Solar Side voltage` | PV **V** |
| 7 | `solar_current` | `INA226 Solar Side current` | PV **A** |
| 8 | `total_energy` | `INA226 Load Side total energy` | **Wh** |
| 9 | `solar_status` | `INA226 Solar Side solar status` | `Low` / `Moderate` / `High` |
| 10 | `current_load` | `INA226 Load Side battery load` | **AC Load Output, W** |
| 11 | `device_status` | `ESP32 Status` | `Online` / `Offline` |
| 12 | `last_seen` | `ESP32 Last seen` | `timestamptz` |
| 13 | `dod_status` | `INA226 Load Side dod_status` | `Safe` / `Unsafe` |
| 14 | `solar_temperature` | `DHT11 2 Solar Temp` | °C **Panel Temp** |
| 15 | `solar_temperature_status` | `DHT11 2 Solar Temp Status` | `Nominal/Elevated/High/Critical/Critical (rapid rise)/Critical (sensor fault)` |
| 16 | `interior_temp` | `DHT22 Interior Temp` | °C **Inside Box** |
| 17 | `interior_temp_status` | `DHT22 Interior Temp Status` | same enum |
| 18 | `voltage` | `INA226 Voltage` | battery **V** |
| 19 | `watt_hours` | `INA226 Load Side battery watt_hour` | **usable Wh** (`watt_hours`) |
| 20 | `heartbeat_expires_at` | `heartbeat_expires_at` | `timestamptz` |
| 21 | `cumulative_energy_input_wh` | `cumulative_energy_input_wh` | total collected solar energy **Wh** (running total) |
| 22 | `cumulative_energy_output_wh` | `cumulative_energy_output_wh` | **non-UI `NON_UI_MONITORING_COLUMNS`** |
| 23 | `ESP32 Sampled at` | `ESP32 Sampled at` | **non-UI** |
| 24 | `monitor_id` | `monitor_id` | **`INTERNAL_MONITORING_COLUMNS`** |
| 25 | `user_id` | `user_id` | **`INTERNAL_MONITORING_COLUMNS`** |

**Dropped / not present:** `battery_temperature`, `battery_temperature_status`, `DS18B20 1 Battery Temp`, `DS18B20 1 Battery Temp Status`. **No `current_load`/`battery_level` raw. `monitoring_history` uses snake_case.** `last_seen`, `device_status`, `heartbeat_expires_at`, `ESP32 Sampled at`.

---

## B. Per dashboard monitoring card → UI element → column

| Card | UI element | Normalized column / source | Live raw / note |
|------|-----------|----------------------------|-----------------|
| **`ScreenHeaderCard`** | title / subtitle (`Dashboard`, subtitle) | **`dashboard.home.*` i18n** | **not DB** |
| **`DeviceOfflineCard`** | title `Device Offline — Paused` / `You're offline — showing last readings.`, subtitle `Last seen {{time}}`/`Last seen unavailable`, right `last updated`, **SVG dot** | `device_status`, `last_seen`, `stale`, `connected`, `cachedAt`, `deviceOffline`, `phoneOffline`, `showStatusBanner`, `lastSeenLabel`, `lastUpdatedLabel`, `StatusDot` | `ESP32 Status`, `ESP32 Last seen`; `useConnectivity`, `useMonitoringContext`; **no emoji** |
| **`PvCard` "PV Input (Solar)"** | header value **PV Input W** + `live rate`, `W` | `monitoring.solar_input` | `INA226 Solar Side input` |
| | status pill | `monitoring.solar_status` | `INA226 Solar Side solar status` |
| | **PV Voltage** | `monitoring.solar_voltage`, `V` | `INA226 Solar Side voltage` |
| | **PV Current** | `monitoring.solar_current`, `A` | `INA226 Solar Side current` |
| | **Solar Yield** | `monitoring.cumulative_energy_input_wh`, `Wh` (2dp) | `cumulative_energy_input_wh` (total collected solar energy, running total) |
| | **Panel Temp (DHT11)** `°C • status` | `monitoring.solar_temperature`, `monitoring.solar_temperature_status` | `DHT11 2 Solar Temp`, `DHT11 2 Solar Temp Status` |
| | `online` + spinning | `deviceOnline`, `stale`, `MonitoringContext`, `solar_input`, `reduceMotion` | `ESP32 Status`, `last_seen` |
| **`BatteryStatusCard` "Battery Bank"** | header **%** + **`X Wh usable • …`** | `monitoring.battery_level`, `usableWh` | `INA226 Voltage Percentage`; `watt_hours` + `BATTERY_USABLE_WH`/`BATTERY_RESERVE_WH` |
| | status `resolveBatLabel` `Charging/Discharging/Standby/Charge Needed/Offline/Reading Error` | `monitoring.battery_status`, `cutoff`, `online` | `INA226 Load Battery status`; **20% `BATTERY_RESERVE_WH=151.2 Wh`**; 30–40% warn |
| | **Voltage** | `monitoring.voltage`, `V` | `INA226 Voltage` |
| | **Time Remaining** | `monitoring.time_remaining` | `INA226 Load battery time remaining` |
| | **20% Cutoff** | **`BATTERY_RESERVE_WH=151.2 Wh` constant** | not a DB col |
| | **Inside Box (DHT22)** `°C • status` | `monitoring.interior_temp`, `monitoring.interior_temp_status` | `DHT22 Interior Temp`, `DHT22 Interior Temp Status`; **no humidity column** |
| | `dod_status` | `monitoring.dod_status` | `INA226 Load Side dod_status`; rendered through protection + advisory output |
| **`AcLoadCard` "AC Load Output"** | header **AC Load W** + est time + `•` | `monitoring.current_load`, `netDrain`, `usableWh`, `cutoff` | `INA226 Load Side battery load`, `INA226 Solar Side input`, `watt_hours` |
| | **AC Voltage** | **`220 V` synthetic (online, `!cutoff`, `loadV`); `0`/`—`** | **not a DB column** |
| | **Load Current** `A` | `loadW / 220`, `loadV` | **derived**, not DB `solar_current` |
| | **Consumed / Last Used** `Wh` | `monitoring.total_energy`, `Wh` | `INA226 Load Side total energy` |
| | **Inverter X W (Exempt idle)** | **`INVERTER_IDLE_W=6`** | constant; `online`, `cutoff` |
| | **Devices X W** | `loadW - inverterW` (`applianceW`) | derived `current_load` |
| | **View (n)** electronics | `electronics` table + `fetchSelectedElectronics` count | **`electronics`, NOT `monitoring`** |
| **`PowerHeadroomCard` "STRICT POWER HEADROOM"** | Max safe add / advisory, offline/cutoff, `detail` | `SystemFlowMetrics` `safeMaxW`, `headroomW`, `advisoryW`, `cutoff`, `online` | **derived `getSystemFlowMetrics`** from `battery_level`, `current_load`, `solar_input`, `watt_hours`, `device_status`, `online`; **not a direct column** |
| **`BatteryProtectionPanels`** | protection | `batteryProtection`, `usableWh`, `usablePercent` | `batteryEnergy`, `dod_status`, `watt_hours`, `battery_level` |
| **`SystemAdvisoryBanner`** | advisory | `SystemAdvisory`, `getSystemAdvisories` | derived `unlistedLoad`, `headroom`, `cutoff`, `warning`, `inverterGuidance`, `systemFlow`, `dashboardElectronics`, **`electronics`** |
| **`WeatherCard`** | weather | `weather`, `forecast`, `weatherError` | **weather API, NOT `monitoring`** |
| **`ActivityCard`** | activity | activity feed | **`activity_logs`, NOT `monitoring`** |

---

## C. Non-UI / not columns

- `monitoring` **`INTERNAL_MONITORING_COLUMNS`** `monitor_id`, `user_id`.
- `monitoring` **`NON_UI_MONITORING_COLUMNS`** `cumulative_energy_output_wh`, `ESP32 Sampled at`.
- **`AC Voltage=220`, `Load Current`, `usableWh`, `netDrain`, `applianceW`, `inverterW`, `headroom`, `advisory`, `cutoff`, `warning`, `fillPct`, `estHoursLeft`, `Solar Yield`, `Battery Current`, `RH`, `%`, `W`, `Wh`, `A`, `V`, `°C`.** `INVERTER_IDLE_W=6`, `INVERTER_EFFICIENCY=0.9`, `BATTERY_CAPACITY_WH=756`, `BATTERY_USABLE_WH=604.8`, `BATTERY_RESERVE_WH=151.2`, `BATTERY_DOD=0.8`, `MAX_SAFE_LOAD_W=600`, `computeWattCap`, `formatHours`.
- **`electronics`** separate (`app_id`, `user_id`, `electronics_name`, `type`, `catalog_key`, `watts`, `selection`, `archive`, `image_url`, `created_at`, `date_created`).
- **`weather`/`forecast`, `activity_logs`, `notifications`, `users`, `components`.**

---

## D. `monitoring_history` (analytics table; NOT the dashboard card source)

`history_id`, `monitor_id`, `user_id`, `recorded_at`, `battery_level`, `battery_status`, `time_remaining`, `solar_input`, `solar_status`, `current_load`, `device_status`, `last_seen`, `dod_status`, `solar_temperature`, `solar_temperature_status`, `voltage`, `watt_hours`, `cumulative_energy_input_wh`, `cumulative_energy_output_wh`, `energy_input_wh`, `energy_output_wh`, `interior_temp`, `interior_temp_status`, `solar_timer`, `solar_voltage`, `solar_current`, `total_energy`, `interval_seconds`, `heartbeat_expires_at`. **No `battery_temperature`.**

---

## Honest gaps (current UI, not introduced here)

- `PvCard` **Solar Yield** now uses `monitoring.cumulative_energy_input_wh` (total collected solar Wh). Battery **`% RH`** = **no matching `monitoring` column.**
- `AcLoadCard` `AC Voltage=220`, `Load Current` derived; **not** DB `solar_current`.
- `PowerHeadroomCard`, `BatteryProtectionPanels`, `SystemAdvisoryBanner` **derived**, not direct columns.
- `formatMetric` → **`--`** for invalid numeric; `m` → **`—`** for invalid numeric; **offline doesn’t clear last-known readings**.

**No DB changes needed; `monitoring` column names are correct.**

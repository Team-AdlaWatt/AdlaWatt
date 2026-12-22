[![Android Builds](https://github.com/Team-AdlaWatt/AdlaWatt/actions/workflows/android.yml/badge.svg)](https://github.com/Team-AdlaWatt/AdlaWatt/actions/workflows/android.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Expo](https://img.shields.io/badge/Expo-58-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![ESP32](https://img.shields.io/badge/ESP32-IoT-E7352C?logo=espressif&logoColor=white)](https://www.espressif.com/)

# AdlaWatt: An IoT-Based Off-Grid Solar Backup Power System with Real-Time Energy Monitoring and Appliance Recommendation

> **One-line tagline:** Transportable off-grid solar backup for outage-prone households — live energy monitoring, exact-watt appliance recommendation, and safe reuse of what you plug in.

**AdlaWatt** is a transportable, IoT-based off-grid solar energy harvesting system for households facing electricity interruptions. A solar panel charges a 12 V / 60 Ah battery bank inside a lockable enclosure, and a built-in AC outlet supplies compatible appliances up to **600 W**. An ESP32 reads solar, battery, load, and temperature data; an Expo / React Native app provides live monitoring, appliance recommendations, notifications, activity logs, and historical CSV/PDF reports.

[Project site](https://team-adlawatt.github.io/AdlaWatt/) · [Source code](https://github.com/Team-AdlaWatt/AdlaWatt) · [User Manual](docs/USER-MANUAL.md) · [Security Policy](SECURITY.md)

> **Project Status:** In development. The app is integrated with Supabase and the ESP32 telemetry contract; ESP32 firmware is maintained outside this repository. App version **1.0.0**. AdlaWatt is a backup power source, **not** a replacement for the electrical grid.

---

## Abstract

Households in outage-prone areas lack affordable, safe backup power that is easy to run and monitor. AdlaWatt combines a transportable off-grid solar harvesting system with an ESP32 sensor stack and a Supabase-backed Expo / React Native app. The system charges a 12 V / 60 Ah battery bank, supplies compatible appliances up to 600 W through a built-in AC outlet, and streams battery, solar, load, and temperature telemetry live. A **safety-aware appliance recommendation** engine labels each appliance **OK to use** or **Not advisable** from remaining energy, battery voltage, and **exact power draw**, while **mandatory plug-in registration** captures new loads above 7 W. **Online-gated notifications**, historical **CSV/PDF** reports, a role-gated **read-only admin dashboard**, and a synced **User Manual** support safe everyday use. As an academic capstone (**SDG 7 — Affordable and Clean Energy**), the project is evaluated with a single prototype in selected households in Sto. Niño, Manolo Fortich, Bukidnon, Philippines, with usability measured via the **System Usability Scale (SUS)**. *(Formal outcome metrics and SUS score are reported in the manuscript; not duplicated here.)*

---

## Table of Contents

1. [Background and Objectives](#background-and-objectives)
2. [Features](#features)
3. [Methodology](#methodology)
4. [Tech Stack and Requirements](#tech-stack-and-requirements)
5. [Installation and Setup](#installation-and-setup)
6. [Usage](#usage)
7. [User Roles and Admin Dashboard](#user-roles-and-admin-dashboard)
8. [Data Availability](#data-availability)
9. [Reproducing the Results](#reproducing-the-results)
10. [Repository Structure](#repository-structure)
11. [Results and Findings](#results-and-findings)
12. [Documentation](#documentation)
13. [Security](#security)
14. [FAQ](#faq)
15. [Changelog](#changelog)
16. [Team and Acknowledgments](#team-and-acknowledgments)
17. [Citation](#citation)
18. [License](#license)
19. [Contact](#contact)

---

## Background and Objectives

### Problem statement

Electricity interruptions are common in outage-prone areas, and commercial backup systems are often expensive, opaque, or hard to monitor. Users frequently cannot tell whether a battery can safely carry a given appliance, leading to unsafe loading or wasted stored energy. Existing off-grid kits rarely provide real-time, trustworthy sensing plus safe appliance guidance in one affordable package.

### Objectives

1. Harvest and store solar energy in a lockable transportable enclosure (12 V / 60 Ah).
2. Measure battery, solar, load, and temperature with an ESP32 and canonical sensors; report live and historical data to a mobile app.
3. Recommend safe appliance use (**OK to use** / **Not advisable**) from remaining energy, voltage, and exact appliance wattage.
4. Capture newly plugged-in loads above 7 W through **mandatory registration** to keep tracking accurate.
5. Notify users of critical conditions **only while the unit is online**; offer alert email, offline reminders, and vibration.
6. Provide a role-gated **read-only admin** dashboard for monitoring.
7. Evaluate usability with **SUS** on a deployed prototype.

### Scope and limitations

- **In scope:** transportable single-unit prototype; compatible household appliances up to **600 W total**; exact-watt recommendation; mandatory plug-in registration; live + historical monitoring; online-gated notifications; CSV/PDF reports; read-only admin; English/Filipino/Cebuano app UI (admin is English-only).
- **Out of scope:** grid-tie/replacement; high-power appliances (e.g., air-conditioners, washing machines, electric stoves); guaranteed continuous off-grid operation; commercialization; open-source relicensing; multi-unit fleet control; admin write actions. Never run `supabase db push --include-all` — live data must be preserved.
- **Academic context:** SDG 7 (Affordable and Clean Energy); Northern Bukidnon State College, Bukidnon, Philippines; single prototype evaluated in selected households in **Sto. Niño, Manolo Fortich, Bukidnon**; manuscript dated July 2025.

---

## Features

> Features marked **(implementation addition)** extend beyond the manuscript's stated core scope.

- **Real-Time Monitoring** — Battery status, voltage, energy, current load, depth of discharge, solar input, solar voltage/current, AC load voltage/current, temperatures, and device status, updating live via Supabase Realtime.
- **Appliance Recommendations** — Each appliance is labeled **OK to use** or **Not advisable** from remaining battery energy, voltage, and its single **exact wattage (1–600 W)**. New loads above 7 W trigger **mandatory plug-in registration** (name, exact watts, area, optional photo; Detected / Recent / Catalog) before tracking.
- **Weather Information** — Current temperature, condition, and location via OpenWeatherMap. Current GPS position snaps to the nearest of 467 configured Bukidnon places within 10 km for exact-coordinate requests; a 5-day feed is shown with a 4-day outlook. *(Forecast and location snapping are implementation additions.)*
- **Notifications** — Critical battery, temperature, solar, load, and device-status alerts. Hardware and stale-data alerts run only while the unit is **Online**; a **Device Offline** event, alert-only email via a Supabase Edge Function, offline reminders, and vibration cover the rest. *(Implementation addition.)*
- **Historical Data & Reports** — Rolling Daily / Weekly / Monthly / Yearly charts, **Generate Overall Report**, manual From/To ranges, and **CSV/PDF** export via share sheet, device storage, and open file. *(Implementation addition.)*
- **Component Health** — Live Active / Inactive status for the app's canonical installed components; all inactive when the device is offline.
- **Activity Logs** — History of system events, separate from notifications.
- **BLE Device Provisioning** — Add Device screen configures the unit's Wi-Fi and optional `monitor_id` over the `AdlaWatt-AW-01` BLE link; no Supabase credentials are sent to the device.
- **Admin Dashboard (implementation addition)** — Role-gated, read-only in-app dashboard with exactly two screens (**Analytics** + **Users**); pinned light mode and English-only.
- **Personalization (implementation addition)** — Dark mode, font size and family, language (English, Filipino, Cebuano), vibration, and email notification preferences.
- **Offline Support (implementation addition)** — Dashboard shows last cached readings with an offline banner when there is no connection.

---

## Methodology

### System overview

![AdlaWatt system architecture: solar power flows through a charge controller and battery to an inverter and AC outlet, while an ESP32 sends sensor data through Supabase to the mobile app](site/assets/system-diagram.svg)

The **power path** and **data path** are separate. Solar energy charges the battery and feeds the AC outlet; the ESP32 reads system sensors and sends telemetry to Supabase, where the mobile app receives live updates and historical data.

### How it works

1. **Harvest** — A solar panel charges the battery through a charge controller.
2. **Store** — Two ZENOVA 30Ah batteries are connected in parallel for a 12 V, 60 Ah bank.
3. **Convert** — An inverter supplies the built-in AC outlet for compatible appliances.
4. **Sense** — An ESP32 reads solar, load, voltage, and temperature sensors.
5. **Guide** — The mobile app shows live status and labels appliances **OK to use** or **Not advisable** from remaining energy, voltage, and power draw.

### Data collection, battery model, and storage

- **Sensing** — ESP32 samples solar/load voltage and current (`INA226 Solar`, `INA226 Load`), solar temperature (`DHT11` → `DHT11 2 Solar Temp`), interior temperature (`DHT22` → `DHT22 Interior Temp`), time (`DS3231 RTC`), and system status; drives relay, fan, and local SPI TFT display. `monitoring` and `monitoring_history` also carry nullable `ac_voltage` / `ac_current` columns for a PZEM-004T on the inverter output (`20261213000000_add_ac_monitoring_columns.sql`), while the app's AC Load card currently derives AC voltage and load current from battery state, solar input, and registered electronics. The ESP32 sketch is maintained separately from this repository.
- **Transport** — Telemetry sent over Wi-Fi to **Supabase**; live `monitoring` and append-only `monitoring_history` snapshots (`record_monitoring_snapshot` / `record_monitoring_history`). Stale monitoring marks the device offline (`20261210000000_mark_stale_monitoring_offline.sql`).
- **Battery model** — `756 Wh` nominal / `151.2 Wh` reserve / `604.8 Wh` usable (12.6 V × 60 Ah @ 80% DoD), plus **6 W inverter idle @ 90% efficiency**; safety limits `CAUTION_VOLTAGE=10.8`, `CAUTION_SOC=20`, `UNSAFE_VOLTAGE=10.6`. The rested-voltage 101-row / 1%-step table lives in `src/services/socTable.ts` (`SOC_TABLE`) and is applied conservatively (`soc`/`remainingWh` minima) in recommendation and notification selection. Voltage-only SoC is an estimate, not factory-verified.
- **Registration** — New loads >7 W require mandatory registration before tracking.
- **Storage** — Supabase PostgreSQL + Realtime + Storage; no secrets in the repository.

### Hardware

**Power path**

| Component | Purpose |
|---|---|
| 100 W Jinko Monocrystalline Solar Panel | Collects solar energy |
| 30 A PWM Charge Controller | Regulates battery charging |
| 12 V Battery Bank (ZENOVA 30Ah ×2, parallel) | Stores energy — 12 V, 60 Ah |
| 1500 W Inverter | Converts DC to AC |
| AC Outlet | Powers compatible appliances up to 600 W |

**App canonical installed components** (`src/app/dashboard/components.tsx`, aligned with `supabase/migrations/20261209044813_update_components_current_hardware.sql`):

`ESP32`, `INA226 Solar`, `INA226 Load`, `DHT11`, `DHT22`, `DS3231 RTC`, `Relay Module 5V 1 Channel`, `SPI TFT Display`, `5V DC Fan`.

> The manuscript describes the earlier sensor naming (ESP32-S3, DS18B20); the current app and database canonical list above supersedes it. Physical enclosure/wiring details should be verified against the actual unit. High-power appliances beyond the 600 W limit are excluded.

---

## Tech Stack and Requirements

| Layer | Technology |
|---|---|
| Mobile App | Expo ~58.1.1 (React Native 0.88.1) with Expo Router |
| Language | TypeScript ~6.0.3, React 19.3.0 |
| Backend | Supabase (PostgreSQL, Auth, Realtime, Edge Functions, Storage) |
| Weather | OpenWeatherMap API (current + 5-day feed) |
| Charts | react-native-gifted-charts |
| Reports | jsPDF (web) and expo-print (native), plus CSV |
| Alerts | In-app + AgentMail email via the `send-alert-email` Supabase Edge Function |
| Firmware | ESP32 — maintained outside this repository |

**Requirements:** Node.js and npm; Expo / EAS CLI; Android Studio (for Android builds); a Supabase project; an OpenWeatherMap API key; optionally AgentMail key + Supabase CLI for alert email; ESP32 hardware + sensors (not needed to run the app against Supabase alone).

---

## Installation and Setup

### 1. Clone

```bash
git clone https://github.com/Team-AdlaWatt/AdlaWatt.git
cd AdlaWatt
```

### 2. Environment

Copy [`.env.example`](.env.example) to `.env.local` and fill in your own values. **Never commit real secrets**; `.env*` is ignored except `.env.example`.

```text
EXPO_PUBLIC_SUPABASE_URL=<your-supabase-url>
EXPO_PUBLIC_SUPABASE_KEY=<your-supabase-anon-or-publishable-key>
EXPO_PUBLIC_OWM_KEY=<your-openweathermap-key>
EXPO_PUBLIC_AGENTMAIL_LOGO_URL=<public-url-of-the-email-logo>
```

Run `npm run check:env` to verify required build variables (prints variable names only, never values).

### 3. Install

```bash
npm install
```

### 4. Backend (Supabase)

Apply `supabase/migrations/` in order to a Supabase project. **Never run `supabase db push --include-all`** and never discard live data. Admin RLS grants (`adlawatt_is_admin` + `"Admins can view all …"`) are applied out-of-band; verify `pg_policies` in a new environment.

**Edge Function:** `send-alert-email` — server-side AgentMail proxy (the API key never ships in the app).

```bash
supabase secrets set AGENTMAIL_API_KEY=<agentmail-key>
supabase functions deploy send-alert-email
```

**Storage buckets:** `email-assets` (email logo) and `electronics-images` (custom electronics photos); legacy `appliance-images` URLs/objects remain readable/removable, with upload fallback if only the legacy bucket exists.

### 5. Start and verify

```bash
npm start          # Expo dev client
npm run android    # native Android build/run

npm run typecheck
npm run lint
npx jest --ci
```

---

## Usage

### Get the Android app

Using AdlaWatt requires an AdlaWatt account. Download the Android app, then sign in or create an account.

<p align="center">
  <a href="https://drive.google.com/file/d/1_U6wsfmGzkR7SAsvuEIvkj5s4hmyQvyV/view?usp=drive_link">
    <img src="assets/images/adlawatt-app-qr.png" alt="QR code to download the AdlaWatt Android app" width="220">
  </a>
</p>

1. Scan the QR code or [open the download page](https://drive.google.com/file/d/1_U6wsfmGzkR7SAsvuEIvkj5s4hmyQvyV/view?usp=drive_link).
2. Tap **Install**. If Android blocks the install, allow your browser to install unknown apps (Android 8.0+: Settings → Apps → Special app access → Install unknown apps → your browser; Android 7.1.1 and lower: Settings → Security → Unknown sources).

### App screens

Routes are defined in [`src/constants/routes.ts`](src/constants/routes.ts):

- **Opening / Onboarding** — `/` splash, `/onboarding` five-slide intro synced with the current system and dashboard tokens. *(implementation addition)*
- **Auth** — `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/callback`: username/email + password or Google sign-in; email confirmation and password reset. *(implementation addition)*
- **Dashboard** — `/dashboard`: live battery, solar, load, AC Load card, weather, offline banner with last cached readings.
- **Electronics** — `/dashboard/electronics`: exact 1–600 W, **OK to use / Not advisable**, mandatory registration for loads >7 W, catalog + custom + archive.
- **Components** — `/dashboard/components`: the nine canonical installed parts, all Inactive when offline.
- **Activity Logs** — `/dashboard/activity-logs`: user/action history, separate from notifications.
- **Analytics** — `/dashboard/analytics`: rolling Daily/Weekly/Monthly/Yearly charts, peak series via `get_analytics_peak_series`, **Generate Overall Report**, CSV/PDF saved panel with Open file and share sheet actions.
- **Notifications** — `/dashboard/notifications`: online-gated alerts, alert email, OS tray mirror, reminders, vibration.
- **Menu** — `/dashboard/menu`: account profile, Add Device, Preferences, About Us, User Manual.
- **Add Device** — `/dashboard/add-device`: BLE provisioning of the unit's Wi-Fi with a Turn Off Bluetooth control.
- **Preferences** — `/dashboard/preferences`: single dashboard-sized settings sheet (theme, font size/family, language, vibration, guidance messages, reminders, email notifications).
- **About Us / User Manual** — `/dashboard/about-us`, `/dashboard/user-manual`: team credits and in-app household manual.
- **Admin (hidden)** — `/admin`: `role = 'admin'` only; read-only Analytics + Users (not in household manual).

### Latest shipped changes

- Onboarding slides synced with current system and dashboard sizing (`26a3168`, `2121325`).
- Add Device BLE card with a Turn Off control (`b2ccb38`); removed the monitoring-assignment gate before provisioning (`7358f2d`).
- Report share sheet moved into the saved CSV/PDF panel (`e6f547e`); peak chart points connected across no-data gaps (`019ce14`).
- In-app notifications mirrored to the phone's OS tray (`eecc8f3`).
- Preferences boxes merged into one dashboard-sized sheet (`a4a15c5`).
- AC Load card derived from monitoring data (`cf72956`); `ac_voltage` / `ac_current` columns added for PZEM-004T (`20261213000000`).
- Stale monitoring marks the device offline and components follow device status (`20261210000000`, `20261210000001`).

See [`docs/USER-MANUAL.md`](docs/USER-MANUAL.md) (v1.1, kept in sync with the in-app manual).

---

## User Roles and Admin Dashboard

| Role | Access |
|---|---|
| Household User | Mobile app: dashboard, exact-watt appliance recommendations, mandatory plug-in registration, historical data + CSV/PDF reports, component status, online-gated notifications + alert email, activity logs, and settings |
| Admin | Role-gated read-only dashboard (`/admin`, `users.role = 'admin'`): **Analytics** (fleet-wide monitoring, no PII) + **Users** (account + per-user system summary; admin RLS read). No editing, no export, no notification bell. |

The admin UI lives in `src/admin/` behind the role gate in `src/app/admin/`. Signing in with an `admin` account lands on it automatically; household users are redirected to `/dashboard` and signed-out users to `/login`. **Exactly two read-only tabs** (`analytics | users`), pinned light + Inter + English.

**Data access (read-only):**

- **Analytics tab** — `get_admin_fleet_overview` + `get_admin_fleet_history` **SECURITY DEFINER** RPCs (`supabase/migrations/20261123135358_admin_monitoring_rpcs.sql`, admin-role checked, `authenticated` only), returning fleet aggregates / 24h, 7d, 30d buckets with no user IDs, emails, usernames, or raw rows.
- **Users tab** — direct Supabase selects on `users`, `monitoring`, and paginated `monitoring_history`, permitted by admin **RLS SELECT** policies (`adlawatt_is_admin()`). Per-user detail is bucketed client-side; no DB writes.

> Admin RLS grants are applied out-of-band to the live project (not a repo migration). Verify `pg_policies` / `adlawatt_is_admin` before relying on them. Admin is intentionally excluded from the household User Manual.

---

## Data Availability

- **Generated telemetry** — app reads `monitoring` + `monitoring_history`; analytics/reports derive from `monitoring_history` and `get_analytics_peak_series` (`supabase/analytics_peak_series.sql`). No re-collection is needed to reproduce **app behavior**; **formal results** require evaluation data from the manuscript.
- **Sensor sources** — ESP32 + `INA226 Solar` / `INA226 Load` + `DHT11` (solar temp) + `DHT22` (interior temp) + `DS3231 RTC`, sent to **Supabase**; nullable `ac_voltage` / `ac_current` columns are reserved for a PZEM-004T on the inverter output.
- **External source** — **OpenWeatherMap** (weather); location snapping uses `src/data/weather.json` (467 Bukidnon places); no PII in weather.
- **Core Supabase tables:** `users`, `monitoring`, `monitoring_history`, `electronics`, `notifications`, `activity_logs`, `components`. (`appliances` was renamed to `electronics` in `20261022000000` / `20261026000000`; the early `devices`, `device_secrets`, `device_commands`, and `device_command_nonces` tables were dropped.)
- **Database functions:** `record_monitoring_snapshot` / `record_monitoring_history` (deployed triggers), `get_analytics_peak_series`, `get_admin_fleet_overview`, `get_admin_fleet_history`, and out-of-band `adlawatt_is_admin` RLS helpers.

**Privacy / ethics.** Household data lives in Supabase; no secrets in the repo. Admin fleet analytics expose no PII, while the admin Users view can read household info per the app's Terms & Conditions privacy notice. Evaluation participation/field data handling is described in the manuscript; no public dataset release is claimed.

---

## Reproducing the Results

1. **Code** — clone this repository, `npm install`, copy `.env.example` to `.env.local` and fill in values, apply `supabase/migrations/` (never `--include-all`), then `npm start`.
2. **App behavior** — run `npm run typecheck`, `npm run lint`, `npx jest --ci`; verify on Android that canonical components, exact 1–600 W recommendations, mandatory >7 W registration, online-gated notifications, CSV/PDF reports, and the read-only admin dashboard work as described.
3. **Manual parity** — `docs/USER-MANUAL.md` v1.1 + in-app mirror; no admin guide in the household manual.
4. **Formal research results** — SUS and field outcomes require the manuscript/evaluation data; they are **not fully reproducible from this repo alone**, and no numbers are invented here. On-device visual verification was not performed in this environment.

---

## Repository Structure

```text
AdlaWatt/
├── .github/workflows/       # CI (android.yml) and GitHub Pages (pages.yml)
├── docs/                    # User manual, UI standards, implementation plans, known issues
├── markdown/                # Manuscript-vs-app comparison and column references
├── skills/                  # Agent personas (DESIGNER.md, DEVELOPER.md)
├── src/
│   ├── app/                 # Expo Router screens (opening, auth, onboarding, dashboard, admin)
│   ├── admin/               # Admin UI, guard, formatters, data shaping
│   ├── components/          # Charts, dashboard cards, forms, layout, UI primitives
│   ├── constants/           # Routes, catalog, colors, theme, sizing, battery constants
│   ├── context/             # Auth, monitoring, settings, theme, critical warning
│   ├── hooks/               # Shared React hooks
│   ├── locales/             # en, fil, ceb
│   ├── services/            # Monitoring, recommendation, notifications, analytics, admin, ...
│   ├── utils/               # Monitoring display, AC derivation, formatting, sharing
│   ├── lib/supabase.ts      # Supabase client
│   └── data/weather.json    # Local Bukidnon weather snapping
├── supabase/
│   ├── functions/send-alert-email/
│   ├── migrations/
│   ├── analytics_peak_series.sql
│   └── config.toml
├── assets/                  # Referenced images, logos, electronics, components
├── site/                    # GitHub Pages landing page
├── scripts/                 # check-env, verify-monitoring-schema, bench-monitoring-fetch
├── jest/                    # Jest mocks
├── .env.example             # Placeholder environment template
├── SECURITY.md              # Security policy and disclosure
├── AGENTS.md                # Assistant instructions
└── README.md                # This file
```

---

## Results and Findings

**Current, verifiable engineering results (app v1.0.0):**

- Live monitoring + canonical installed-component health.
- Exact 1–600 W appliance recommendation; **OK to use / Not advisable**; mandatory >7 W registration.
- Online-gated notifications; **Device Offline**; alert email; offline reminders; vibration.
- Rolling analytics + **CSV/PDF**; scrollable charts; **Generate Overall Report**.
- Read-only **2-screen admin**; admin RLS + SECURITY DEFINER fleet RPCs; pinned light + English.
- **Quality:** TypeScript, ESLint, and Jest CI green; User Manual v1.1 synced.
- **Goal alignment:** **SDG 7**.

**Research results.** Usability measured with **SUS**; prototype evaluated in **Sto. Niño, Manolo Fortich, Bukidnon**. **SUS score, participant counts, statistical results, and figures are in the manuscript — not asserted here.** *(Add paper link + metrics when public.)*

---

## Documentation

- [User Manual](docs/USER-MANUAL.md) — setup, screens, everyday use; **v1.1**; household-only.
- [Build Plan](docs/buildplan.md) — build and OTA update workflow.
- [UI Standards](docs/UI-STANDARDS.md) — visual and interaction rules.
- [Known Issues](docs/ISSUES.md) — current bugs, fixes, verification notes.
- [Implementation Notes](docs/implementation-plan/) — subsystem design documents.
- [Manuscript vs. App Comparison](markdown/manuscript-vs-app-comparison.md) — claim-by-claim alignment.
- [Project Site](https://team-adlawatt.github.io/AdlaWatt/) — GitHub Pages landing (deploys from `development`).

---

## Security

See [SECURITY.md](SECURITY.md) for supported versions, private vulnerability reporting, and configuration rules. In brief: no secrets in git (`.env*` ignored except `.env.example`), `EXPO_PUBLIC_*` variables are public by design, `AGENTMAIL_API_KEY` stays server-side in Supabase secrets, admin access is role-gated and read-only, and no service-role keys ship in the client.

---

## FAQ

### What is AdlaWatt?

AdlaWatt is an IoT-based transportable off-grid solar backup power system with an ESP32 monitor and a mobile app for real-time energy monitoring, appliance recommendations, notifications, and outage planning.

### How does AdlaWatt monitor solar and battery data?

An ESP32 reads voltage, current, and temperature sensors, sends readings to Supabase, and the app displays live battery, solar, load, and system-health data.

### What appliances can AdlaWatt power?

Compatible household appliances up to **600 W total** through the built-in AC outlet. High-power appliances such as air-conditioners, washing machines, and electric stoves are excluded. The app compares remaining energy, battery voltage, and appliance **exact** power draw to label items **OK to use** / **Not advisable**; new loads above 7 W require mandatory registration.

### Is AdlaWatt available for purchase?

No. AdlaWatt is an academic capstone prototype in development and is not a commercial product.

### Is the AdlaWatt source code open source?

The repository is publicly viewable, but **no open-source license is specified**. Reuse, redistribution, or modification requires permission from the authors.

### Where was AdlaWatt built?

Developed by the **AdlaWatt Research and Development Team** at **Northern Bukidnon State College**, Bukidnon, Philippines. Prototype evaluated in **Sto. Niño, Manolo Fortich, Bukidnon**.

---

## Changelog

> Changelog entries describe implementation changes, including additions beyond the manuscript scope.

- **Repository cleanup** — removed scratch/planning files and unreferenced assets; added `SECURITY.md` and `.env.example`; refreshed README, User Manual, and GitHub Pages to match the canonical 9 components, 7 core tables, and 21 routes.
- **Latest app polish** — synced onboarding slides; Add Device BLE card with Turn Off; report share sheet inside saved panel; OS notification tray mirror; single dashboard-sized Preferences sheet; derived AC Load card + PZEM-004T-ready `ac_voltage`/`ac_current` columns; stale-monitoring offline marking.
- **README restructure** — academic front-door order; added Abstract, Background & Objectives, Methodology, Data Availability, Reproducing the Results, Results, Team & Acknowledgments, Citation, Contact.
- **User Manual v1.1** — in-app + `docs/USER-MANUAL.md` synced; OTA-published.
- **Notifications** — hardware + *Monitoring Data Stale* gated to **Online**; **Device Offline**; **alert-only email**; offline reminders; vibration.
- **Electronics** — **single exact wattage (1–600 W)**; **mandatory plug-in registration** >7 W; catalog + custom + archive.
- **Analytics** — rolling **Daily/Weekly/Monthly/Yearly**; **Generate Overall Report**; CSV/PDF; share sheet + device storage + open file.
- **Admin Dashboard** — **2 read-only screens** (Analytics + Users); admin RLS + SECURITY DEFINER fleet RPCs; pinned light + English.
- **Bukidnon weather snapping**, **appliance catalog**, **battery model**, **self-hosted auth**, **EN/FIL/CEB**, **17-chart CSV/PDF analytics**.

---

## Team and Acknowledgments

**AdlaWatt Research and Development Team** — developers (order matches in-app About Us; roles per `src/app/dashboard/about-us.tsx`):

- **Francis Adrian Idul** — Programmer
- **Rhics T. Geonzon** — Documenter
- **Troy M. Rojo** — Data Analyst

**Affiliation.** Northern Bukidnon State College, Bukidnon, Philippines. Academic capstone project.
**Adviser / Panel / Program & academic year:** *(TBD — confirm exact details before publishing.)*

**Evaluation field.** Single prototype evaluated in selected households in **Sto. Niño, Manolo Fortich, Bukidnon**.

**Acknowledgments.** Northern Bukidnon State College; households in Sto. Niño for field evaluation; open-source libraries (Expo, React Native, Supabase, react-native-gifted-charts, jsPDF, expo-print); ESP32 ecosystem; OpenWeatherMap; AgentMail.

---

## Citation

*(Ready-to-copy; confirm fields before publishing.)*

```bibtex
@misc{adlawatt2026,
  title  = {AdlaWatt: An IoT-Based Off-Grid Solar Backup Power System with Real-Time Energy Monitoring and Appliance Recommendation},
  author = {Idul, Francis Adrian and Geonzon, Rhics T. and Rojo, Troy M.},
  year   = {2026},
  note   = {Academic capstone project, Northern Bukidnon State College, Bukidnon, Philippines},
  howpublished = {\url{https://github.com/Team-AdlaWatt/AdlaWatt}}
}
```

*Manuscript year July 2025; repo copyright 2026.*

---

## License

This project is an academic capstone with **no open-source license specified**. The repository is publicly viewable, but **no reuse, redistribution, or modification without permission from the authors**; all rights are reserved. Copyright © 2026 AdlaWatt Research and Development Team.

---

## Contact

- **Issues / support:** [GitHub Issues](https://github.com/Team-AdlaWatt/AdlaWatt/issues) *(preferred for bugs/reproducibility)*.
- **Security reports:** [Private vulnerability reporting](https://github.com/Team-AdlaWatt/AdlaWatt/security/advisories/new).
- **In-app:** Menu → About Us → contact; household help: `docs/USER-MANUAL.md`.
- **Institutional email:** *(TBD — provide Northern Bukidnon State College contact.)*
- **Maintainers:** AdlaWatt Research and Development Team (see [Team and Acknowledgments](#team-and-acknowledgments)).

No commercial support; academic capstone.

[![Android Builds](https://github.com/Team-AdlaWatt/AdlaWatt/actions/workflows/android.yml/badge.svg)](https://github.com/Team-AdlaWatt/AdlaWatt/actions/workflows/android.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Expo](https://img.shields.io/badge/Expo-57-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![ESP32-S3](https://img.shields.io/badge/ESP32--S3-IoT-E7352C?logo=espressif&logoColor=white)](https://www.espressif.com/)

# AdlaWatt: An IoT-Based Off-Grid Solar Backup Power System with Real-Time Energy Monitoring and Appliance Recommendation

> **One-line tagline:** Transportable off-grid solar backup for outage-prone households — live energy monitoring, exact-watt appliance recommendation, and safe reuse of what you plug in.

**AdlaWatt** is a transportable, IoT-based off-grid solar energy harvesting system for households facing electricity interruptions. A solar panel charges a 12 V battery bank inside a lockable enclosure, and a built-in AC outlet supplies compatible appliances up to 600 W. An ESP32-S3 reads solar, battery, load, and temperature data; an Expo/React Native app provides live monitoring, appliance recommendations, notifications, activity logs, and historical data.

[Visit the AdlaWatt project site](https://team-adlawatt.github.io/AdlaWatt/) · [View the source code](https://github.com/Team-AdlaWatt/AdlaWatt) · [Read the user manual](docs/USER-MANUAL.md)

> **Project Status:** In Development. The mobile app is integrated with Supabase and an ESP32-S3 hardware feed. The app ships live monitoring, exact-watt appliance recommendation, mandatory plug-in registration, online-gated notifications (in-app + alert email + offline reminders), historical CSV/PDF reports, a role-gated read-only admin dashboard, and an updated in-app User Manual. App version 1.0.0.
>
> AdlaWatt is a backup power source, not a replacement for the electrical grid.

---

## Abstract

Households in outage-prone areas lack affordable, safe backup power that is easy to run and monitor. **AdlaWatt** combines a transportable off-grid solar harvesting system with an ESP32-S3 sensor stack and a Supabase-backed Expo/React Native app. The system charges a 12 V / 60 Ah battery bank, supplies compatible appliances up to 600 W through a built-in AC outlet, and streams battery, solar, load, and temperature telemetry live. A **safety-aware appliance recommendation** engine labels each appliance **OK to use** or **Not advisable** from remaining energy, battery voltage, and **exact power draw**, and **mandatory plug-in registration** captures new loads above 7 W so tracking stays accurate. **Online-gated notifications**, historical **CSV/PDF** reports, a **read-only admin dashboard**, and a synced **User Manual** support safe everyday use. As an academic capstone (**SDG 7 — Affordable and Clean Energy**), the project is evaluated with a single prototype in selected households in Sto. Niño, Manolo Fortich, Bukidnon, Philippines, with usability measured via the **System Usability Scale (SUS)**. *(Formal outcome metrics and SUS score are reported in the manuscript; not duplicated here.)*

---

## Table of Contents

1. [Abstract](#abstract)
2. [Background and Objectives](#background-and-objectives)
3. [Features](#features)
4. [Methodology](#methodology)
5. [Tech Stack and Requirements](#tech-stack-and-requirements)
6. [Installation and Setup](#installation-and-setup)
7. [Usage](#usage)
8. [User Roles](#user-roles)
9. [Admin Dashboard](#admin-dashboard)
10. [Data Availability](#data-availability)
11. [Reproducing the Results](#reproducing-the-results)
12. [Repository Structure](#repository-structure)
13. [Results and Findings](#results-and-findings)
14. [Documentation](#documentation)
15. [FAQ](#faq)
16. [Changelog](#changelog)
17. [Team and Acknowledgments](#team-and-acknowledgments)
18. [Citation](#citation)
19. [License](#license)
20. [Contact](#contact)

---

## Background and Objectives

### Problem statement

Electricity interruptions are common for outage-prone households, and commercial backup systems are often expensive, opaque, or hard to monitor. Users frequently cannot tell whether a battery can safely carry a given appliance, leading to unsafe loading or wasted stored energy. Existing off-grid kits rarely provide real-time, trustworthy sensing plus safe appliance guidance in one affordable package.

### Objectives

**General objective.** Provide an affordable, transportable off-grid solar backup power system that combines energy harvesting, real-time monitoring, and safe appliance recommendation for households experiencing electricity interruptions.

**Specific objectives.**

1. Harvest and store solar energy in a lockable transportable enclosure (12 V / 60 Ah).
2. Measure battery, solar, load, and temperature with an ESP32-S3 and canonical sensors; report live and historical data to a mobile app.
3. Recommend safe appliance use (**OK to use** / **Not advisable**) from remaining energy, voltage, and exact appliance wattage.
4. Capture newly plugged-in loads above 7 W through **mandatory registration** to keep tracking accurate.
5. Notify users of critical conditions **only while the unit is online**; offer alert email, offline reminders, and vibration.
6. Provide a role-gated **read-only admin** dashboard for monitoring.
7. Evaluate usability with **SUS** on a deployed prototype.

### Scope and limitations

- **In scope:** transportable single-unit prototype; compatible household appliances up to **600 W total**; exact-watt recommendation; mandatory plug-in registration; live + historical monitoring; online-gated notifications; CSV/PDF reports; read-only admin; English/Filipino/Cebuano app UI (admin is English-only).
- **Out of scope:** grid-tie/replacement; high-power appliances (e.g., air-conditioners, washing machines, electric stoves); guaranteed continuous off-grid operation; commercialization; open-source relicensing; multi-unit fleet control; admin write actions; **no-data-loss/migration policy must be respected** (no `supabase db push --include-all`).
- **Current status:** in development; **not** a grid replacement; results are from a **single prototype**, not a broad field study; SUS/field results reported in the manuscript.

### Intended audience

- **Panelists / evaluators:** problem, objectives, methodology, results.
- **Future researchers / students:** reproducibility, data, extension points, citation.
- **Household users:** safe operation via `docs/USER-MANUAL.md` + in-app manual.
- **Developers / administrators:** setup, repository structure, Supabase + ESP32 + Expo, admin role.
- **School / institution:** authorship, affiliation, compliance, acknowledgments.

### Academic context

- **Sustainable Development Goal** — SDG 7 (Affordable and Clean Energy).
- **Evaluation** — Usability measured with the **System Usability Scale (SUS)**.
- **Purpose** — Affordable backup power combining off-grid solar harvesting, real-time monitoring, and appliance recommendations.
- **Institution** — Northern Bukidnon State College, Bukidnon, Philippines.
- **Deployment** — Single prototype evaluated in selected households in **Sto. Niño, Manolo Fortich, Bukidnon**.
- **Manuscript date** — July 2025. *(No manuscript/paper link in repo; add when public.)*

---

## Features

> **Scope note:** The manuscript defines the core scope. Features marked **(implementation addition)** are present in the app but extend beyond the manuscript's stated scope.

- **Real-Time Monitoring** — Battery status, voltage, energy, current load, depth of discharge, solar input, solar voltage/current, temperature readings, and device status, all updating live.
- **Appliance Recommendations** — Each appliance is labeled **OK to use** or **Not advisable** based on remaining battery energy, voltage, and power draw. Appliances carry one **exact wattage (1–600 W)**; a new load above 7 W triggers **mandatory plug-in registration** (name, exact watts, area, optional photo, **Detected / Recent / Catalog**; **Recent** re-adds a previously registered item only if its watts match what's now plugged in within tolerance and are still inside current load; re-select, no duplicate) before tracking.
- **Weather Information** — Current temperature, condition, and location. *(The 5-day solar forecast and Bukidnon location snapping are implementation additions.)*
- **Notifications** — Critical battery, temperature, solar, load, and device-status alerts. *(Online-gated hardware/stale alerts, **Device Offline**, alert-only email, vibration, and offline reminders are implementation additions.)* Hardware and stale alerts run only while the unit is **Online**; email is sent for alerts only.
- **Historical Data & Reports** — Charts and reports over selected date ranges and frequencies. *(Rolling Daily/Weekly/Monthly/Yearly, scrollable charts with pinned axis and 0–160 W scale, **Generate Overall Report**, CSV/PDF export via share sheet + **Device storage** + **Open file** are implementation additions.)*
- **Device Status** — Live **Active / Inactive** for the canonical eight parts: **ESP32-S3, INA226 Solar, INA226 Load, DS18B20, DHT11, Relay Module 5V 1 Channel, SPI TFT Display, 5V DC Fan**; all Inactive when the ESP32 is offline.
- **Activity Logs** — A history of system events, separate from notifications.
- **Admin Dashboard (implementation addition)** — Role-gated, read-only in-app dashboard, exactly two screens (**Analytics** + **Users**); admin RLS SELECT for per-user data; pinned light mode + English-only; no admin content in the household User Manual.
- **Personalization (implementation addition)** — Dark mode, font size and family, language (English, Filipino, Cebuano), vibration, and email notifications.
- **Offline Support (implementation addition)** — The dashboard shows the last cached readings with an offline banner when there is no connection.

### Weather Location (implementation addition)

The weather card uses the device's live GPS fix. Within 10 km of one of the 467 configured Bukidnon places, the app requests OpenWeather at that place's exact coordinates for both current weather and forecast, and displays the configured place label instead of OpenWeather's nearby station name. Outside coverage, it keeps the raw GPS fix and OpenWeather's city name, and shows a non-blocking notice. The forecast rows show condition, high temperature with Celsius units, daily max feels-like temperature, and solar outlook without rain-chance percentages.

---

## Methodology

### System overview

![AdlaWatt system architecture: solar power flows through a charge controller and battery to an inverter and AC outlet, while an ESP32 sends sensor data through Supabase to the mobile app](site/assets/system-diagram.svg)

The **power path** and **data path** are separate. Solar energy charges the battery and feeds the AC outlet; the ESP32-S3 reads the system sensors and sends telemetry to Supabase, where the mobile app receives live updates and historical data.

### How it works

1. **Harvest** — A solar panel charges the battery through a charge controller.
2. **Store** — Two ZENOVA 30Ah batteries are connected in parallel for a 12 V, 60 Ah bank.
3. **Convert** — An inverter supplies the built-in AC outlet for compatible appliances.
4. **Sense** — An ESP32-S3 reads solar, load, voltage, and temperature sensors.
5. **Guide** — The mobile app shows live status and labels appliances **OK to use** or **Not advisable** based on remaining energy, voltage, and power draw.

### Data collection and processing

- **Sensing** — ESP32-S3 samples solar/load voltage + current (INA226 Solar/Load), solar-panel temperature (DS18B20), interior temperature (DHT11), derives battery state, drives relay + fan, renders SPI TFT.
- **Transport** — Telemetry sent over Wi-Fi to **Supabase**; live `monitoring`; append-only `monitoring_history`.
- **Processing** — App computes depth of discharge, runtime, energy Wh, appliance safety; **battery model** = **756 Wh nominal / 151.2 Wh reserve / 604.8 Wh usable** (12.6 V × 60 Ah @ 80% DoD) + **6 W inverter idle @ 90% efficiency**; rolling analytics; online-gated notifications.

### Canonical 3S Li-ion rested-voltage table

AdlaWatt saves the provided **101-row / 1%-step** table in `src/services/socTable.ts` as `SOC_TABLE`. Each row preserves **Voltage**, **SoC**, **DoD**, **Remaining Energy (Wh)**, and **Notes**. Key points are **`12.60 V → 100% → 756.0 Wh`**, **`12.20 V → 80% → 604.8 Wh`**, **`11.40 V → 50% → 378.0 Wh`**, **`10.80 V → 20% → 151.2 Wh`** (recommended **80% DoD** cutoff; `CAUTION_VOLTAGE=10.8`, `CAUTION_SOC=20`), **`10.50 V → 10% → 75.6 Wh`**, **`9.00 V → 0% → 0.0 Wh`**, and notes `Full Charge`, `Halfway`, `Low Warning`, `Recommended Cutoff (80% DoD)`, `Critical`, `Empty / Safe Cutoff`. Table `0% = 9.00 V`; **hardware BMS ~8.4 V cutoff is separate**.

Battery constants remain **`BATTERY_CAPACITY_WH=756`**, **`BATTERY_RESERVE_WH=151.2`**, **`BATTERY_USABLE_WH=604.8`**, **`BATTERY_CAPACITY_AH=60`**, **`BATTERY_NOMINAL_VOLTAGE=12.6`**, **`BATTERY_DOD=0.8`**. `SOC_TABLE_CAPACITY_WH=756`, `SOC_TABLE_RESERVE_WH=151.2`, `SOC_TABLE_USABLE_WH=604.8`, `SOC_TABLE_RESERVE_SOC=20`. `DoD = 100 − SoC`; `Remaining Wh = 756 × SoC/100` saved per row. Voltage-only SoC is an estimate; prefer energy counting; not factory-verified. Safety remains **`CAUTION_VOLTAGE=10.8`**, **`CAUTION_SOC=20`**, **`UNSAFE_VOLTAGE=10.6`**, **`Unsafe`**, never clear `Unsafe`, no app-only reliance on firmware cutoff. `applySocTableToBatteryState` is applied in recommendation selection and notification selection; table `soc` + `remainingWh` are **conservative minimums** (`soc=min(existing,table)`, `remainingWh=min(existing,table)`), `dod=Unsafe` if already `Unsafe` or `soc<=20`. `remainingWhFromSoc` returns saved printed Wh for integer SoC; fractional SoC is linear on `756` Wh. Raw upstream `monitoring` `battery_level` / `watt_hours` / `dod_status` are preserved; app `watt_hours` can still override table-derived totals; no Supabase schema rewrite is applied. This repo does not include firmware changes; the ESP32 sketch is maintained separately.
- **Registration** — New loads >7 W require mandatory registration before tracking.
- **Storage** — Supabase PostgreSQL + Realtime + Storage; no secrets in repo; `.env.local` not committed.

### Evaluation design

- **Usability** — **System Usability Scale (SUS)** on a deployed prototype.
- **Field test** — Single prototype in selected households in **Sto. Niño, Manolo Fortich, Bukidnon**.
- **Engineering verification** — `npm run typecheck`, `npx eslint`, **Jest** (**63 suites / 1033 tests** green); manual synced.
- **Scope note** — The manuscript defines core scope; **(implementation addition)** items are beyond manuscript scope. *(Exact SUS score / formal results: see manuscript; not invented here.)*

### Hardware

**Power**

| Component | Purpose |
|---|---|
| 100 W Jinko Monocrystalline Solar Panel | Collects solar energy |
| 30 A PWM Charge Controller | Regulates battery charging |
| 12 V Battery Bank (ZENOVA 30Ah ×2, parallel) | Stores energy — 12 V, 60 Ah |
| 1500 W Inverter | Converts DC to AC |
| AC Outlet | Powers compatible appliances up to 600 W |

**IoT** *(app canonical eight parts)*

| Component | Purpose |
|---|---|
| ESP32-S3 | Main controller and Wi-Fi communication |
| INA226 Solar | Solar voltage / current monitor |
| INA226 Load | Load voltage / current monitor |
| DS18B20 | Solar panel temperature |
| DHT11 | Interior temperature |
| Relay Module 5V 1 Channel | Load control |
| SPI TFT Display | Local real-time info |
| 5V DC Fan | Cooling |

The manuscript limits compatible appliances to **600 W total** and excludes high-power appliances such as air-conditioners, washing machines, and electric stoves.

> Physical build details (full wiring/enclosure) may exceed this app-level canonical list; verify against the actual unit. Hardware and app screens are **not** modified by this documentation work.

---

## Tech Stack and Requirements

> **Scope note:** The manuscript's software specification lists Arduino IDE, Visual Studio Code, C++, JavaScript, CSS, React.js (JSX), Supabase, Expo EAS, GitHub, and Canva. The table below reflects the current implementation, including additions beyond that list.

| Layer | Technology |
|---|---|
| Mobile App | Expo 57 (React Native 0.86) with Expo Router |
| Language | TypeScript |
| Backend | Supabase (PostgreSQL, Auth, Realtime, Edge Functions, Storage) |
| Weather | OpenWeatherMap API (current + 5-day feed, 4 upcoming days shown) |
| Charts | react-native-gifted-charts |
| Reports | jsPDF (web) and expo-print (native), plus CSV |
| Alerts | In-app + AgentMail email via a Supabase Edge Function |
| Firmware | ESP32-S3 — maintained outside this repository |
| App version | 1.0.0 |

### Requirements

- **Node.js** and **npm**
- **Expo CLI / EAS CLI**
- **Android Studio** (for Android)
- **A Supabase project**
- **OpenWeatherMap API key**
- **(For email alerts)** AgentMail key + Supabase CLI; `send-alert-email` Edge Function
- **(For hardware)** ESP32-S3 + sensors; not required to run the app against a Supabase project

---

## Installation and Setup

### 1. Clone

```bash
git clone https://github.com/Team-AdlaWatt/AdlaWatt.git
cd AdlaWatt
```

### 2. Environment

Create a `.env.local` file in the project root. **Never commit real secrets.** This repo ships no `.env`/`.env.local` changes here; keep your keys private.

```text
EXPO_PUBLIC_SUPABASE_URL=<your-supabase-url>
EXPO_PUBLIC_SUPABASE_KEY=<your-supabase-anon-key>
EXPO_PUBLIC_OWM_KEY=<your-openweathermap-key>
EXPO_PUBLIC_AGENTMAIL_LOGO_URL=<public-url-of-the-email-logo>
```

### 3. Install

```bash
npm install
```

### 4. Backend (Supabase)

> **Scope note:** The tables, Edge Function, and storage buckets below describe the current implementation beyond the manuscript's stated scope.

Apply the repo’s `supabase/migrations/` to a Supabase project. **Never run `supabase db push --include-all`** and never lose data. Admin RLS (`adlawatt_is_admin` + `"Admins can view all …"`) is applied out-of-band; verify `pg_policies`.

**Edge Function:** `send-alert-email` — server-side AgentMail proxy (the API key never ships in the app).

```bash
supabase secrets set AGENTMAIL_API_KEY=<agentmail-key>
supabase functions deploy send-alert-email
```

**Storage buckets:** `email-assets` (email logo) and `electronics-images` (custom electronics photos); legacy `appliance-images` URLs/objects remain readable/removable, and uploads fall back if only `appliance-images` exists.

### 5. Start

```bash
npm start
```

### 6. Run on Android

```bash
npm run android
```

### Verification commands

```bash
npm run typecheck
npx eslint .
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

<p align="center"><a href="https://drive.google.com/file/d/1_U6wsfmGzkR7SAsvuEIvkj5s4hmyQvyV/view?usp=drive_link"><strong>Open the download page</strong></a></p>

1. Scan the QR code or open the download page.
2. Tap **Install**.
3. If Android blocks the install, allow your browser to install unknown apps:
   - **Android 8.0+ (API level 26+):** Settings → Apps → Special app access → Install unknown apps → select your browser → allow.
   - **Android 7.1.1 and lower (API level 25 and lower):** Settings → Security → enable **Unknown sources**.

### Using the app

- **Auth** — username/email + password, or **Continue with Google**; email confirmation; password reset. *(implementation addition)*
- **Dashboard** — live monitoring; offline banner; last cached readings.
- **Electronics** — exact 1–600 W; **OK to use / Not advisable**; **mandatory registration** for loads >7 W; catalog + custom + archive.
- **Analytics** — rolling Daily/Weekly/Monthly/Yearly; **Generate Overall Report**; CSV/PDF.
- **Notifications** — online-gated; alert email; reminders; vibration.
- **Components** — canonical 8 parts; inactive when offline.
- **Menu / About** — preferences; User Manual; **developers**.
- **Admin** — `role = 'admin'` → `/admin`; read-only Analytics + Users. *(not in household User Manual)*

### Expected output

- Live readings + historical charts; safe appliance labels; registration flow for new loads; CSV/PDF reports; notifications; (admin) fleet + per-user views.

### User manual

See `docs/USER-MANUAL.md` (v1.1) + in-app **User Manual** (kept in sync). **No admin guide** in the household manual.

---

## User Roles

| Role | Access |
|---|---|
| Household User | Mobile app: dashboard, exact-watt appliance recommendations, mandatory plug-in registration, historical data + CSV/PDF reports, device status, online-gated notifications + alert email, activity logs, and settings |
| Admin | Role-gated read-only dashboard (`/admin`, `role = 'admin'`): **Analytics** (fleet-wide monitoring, no PII) + **Users** (account + per-user system summary/stats; admin RLS read). No editing, no export, no bell. Admin data access follows the Terms & Conditions privacy notice. |

Users sign up with a username, email, and password, or sign in with Google. Passwords can be reset by email. *(Authentication is an implementation addition beyond the manuscript.)*

---

## Admin Dashboard

The in-app admin dashboard lives in `src/admin/` behind the role gate in `src/app/admin/`. Signing in with an `admin` account lands on it automatically; household users are bounced to `/dashboard`, signed-out users to `/login`. The admin role is `users.role = 'admin'`.

**Exactly two read-only screens** (`AdminTab` = `analytics | users`, `src/admin/constants.ts`); no dark mode, no notification bell, no export, no editing; pinned **light + Inter + English** (`src/app/admin/_layout.tsx`); hamburger **Log Out / Exit**; no profile.

```text
src/admin/
├── components/
│   ├── AdminDashboardScreen.tsx   # 2 controlled tabs, read-only, pull-to-refresh, polling
│   ├── AdminAnalyticsTab.tsx      # Fleet-wide monitoring cards
│   ├── AdminUsersTab.tsx          # Users directory (search, role, online, battery, last seen)
│   ├── AdminUserDetailModal.tsx   # Per-user Account + Live system + 24h/7d/30d summary/charts
│   ├── AdminMetricTile.tsx        # Metric tile
│   ├── AdminNavBarTop.tsx         # Top bar + hamburger (Log Out / Exit; no bell/profile)
│   ├── AdminNavBarBottom.tsx      # Analytics / Users tabs
│   ├── AdminScreenContainer.tsx   # Layout shell + bottom tab bar
│   └── AdminTabShared.tsx         # Shared loading/error/header/freshness pieces
├── hooks/
│   └── useAdminGuard.ts           # Client role gate + redirects
├── __tests__/                     # analyticsData / format / userData / userHistory tests
├── analyticsData.ts               # Fleet chart data
├── userData.ts                    # Users directory shaping
├── userHistory.ts                 # Per-user history bucketing (paginated reads)
├── constants.ts                   # Tab + range definitions (24h / 7d / 30d)
└── format.ts                      # Shared value formatters

src/services/adminService.ts       # Admin data access
```

**Data access (two cooperating mechanisms; read-only):**

- **Analytics tab** — `get_admin_fleet_overview` + `get_admin_fleet_history` **SECURITY DEFINER** RPCs (`supabase/migrations/20261123135358_admin_monitoring_rpcs.sql`, admin-role checked, `authenticated` only). Fleet-wide aggregates / time buckets; **no user IDs, emails, usernames, or raw rows returned**. History ranges **24h / 7d / 30d**.
- **Users tab** — direct Supabase selects on `users` + `monitoring` + paginated `monitoring_history`, permitted by admin **RLS SELECT** policies (`adlawatt_is_admin()` + `"Admins can view all users"`, `"Admins can view all monitoring"`, `"Admins can view all monitoring history"`). Per-user detail bucketed client-side. Admin may view household info per the Terms & Conditions; no DB writes.

> The admin RLS grant is applied to the database out-of-band (not a repo migration); verify `pg_policies` / `adlawatt_is_admin` before relying on it.

The admin area is pinned to light mode and English-only, so household theme and language settings never restyle it. **Admin is not documented in the household User Manual.**

---

## Data Availability

- **Generated telemetry** — app reads `monitoring` + `monitoring_history`; analytics/reports derive from `monitoring_history`; no re-collection needed for reproduction of **app behavior**, but **formal results** need the evaluation data from the manuscript.
- **Sensor sources** — on-unit ESP32-S3 + INA226 + DS18B20 + DHT11; sent to **Supabase**.
- **External source** — **OpenWeatherMap** (weather); needs your key; location snapping uses local `src/data/weather.json` (467 Bukidnon places); no PII in weather.
- **App data sources** — Supabase tables; local cached readings; `electronics`; `notifications`; `activity_logs`; `components`.

**Core Supabase tables**

| Table | Purpose |
|---|---|
| `users` | Profiles, role, email-notification preference |
| `monitoring` | Current live sensor readings |
| `monitoring_history` | Historical readings for analytics |
| `electronics` | Household electronics and their power ratings |
| `notifications` | In-app notification records |
| `activity_logs` | System activity history |
| `components` | IoT component list and status |

**Privacy / ethics.** Household data lives in Supabase; **no secrets in repo**; admin **fleet analytics expose no PII**, but admin **Users** view can read household info per the app **Terms & Conditions** privacy notice; admin RLS is applied out-of-band. Evaluation participation/field data handling: see manuscript; households in **Sto. Niño**. No claim of public dataset release.

---

## Reproducing the Results

1. **Code** — clone `revision`; `npm install`; configure `.env.local`; apply `supabase/migrations/` (not `--include-all`); `npm start`.
2. **App behavior** — verify `npm run typecheck`, `npx eslint .`, `npx jest --ci` (**63 suites / 1033 tests**); run on Android; confirm canonical 8 parts, exact 1–600 W, mandatory >7 W registration, online-gated notifications, CSV/PDF, admin read-only.
3. **Manual parity** — `docs/USER-MANUAL.md` v1.1 + in-app mirror; no admin guide.
4. **Formal research results** — SUS + field outcomes require the **manuscript/evaluation data**; **not fully reproducible from this repo alone**; no invented numbers. **Expected runtime:** `jest` ~1 min; Android bundle ~2 min; not benchmarked clean-machine here. **Honest status:** not visually verified on device from this environment.

---

## Repository Structure

```text
AdlaWatt/
├── docs/                    # Project documentation
│   ├── buildplan.md
│   ├── UI-STANDARDS.md
│   ├── USER-MANUAL.md       # v1.1, source of truth
│   ├── ISSUES.md
│   ├── TODO.md
│   ├── RECOMMENDATIONS.md
│   ├── tft-ui-ux.md
│   ├── future-css-ideas/    # Historical design ideas
│   └── implementation-plan/ # Implementation documentation
├── src/
│   ├── app/
│   │   ├── (opening)/splash.tsx
│   │   ├── auth/            # login / register / forgot-password / callback
│   │   ├── dashboard/       # index, electronics, analytics, components, notifications, activity-logs, menu, about-us, user-manual
│   │   └── admin/           # role-gated admin dashboard
│   ├── admin/               # admin UI: tabs, guards, formatters, data
│   ├── components/          # charts, forms, layout, ui
│   ├── constants/           # routes, catalog, colors, theme, sizing
│   ├── context/             # auth, settings, theme
│   ├── hooks/
│   ├── locales/             # en, fil, ceb
│   ├── services/            # monitoring, notifications, analytics, admin, ...
│   ├── lib/supabase.ts
│   └── data/weather.json    # local Bukidnon weather snapping
├── supabase/
│   ├── functions/send-alert-email/
│   └── migrations/
├── assets/                  # images, logos, electronics, components
├── site/                    # SEO landing page (GitHub Pages, deploys from `development`)
├── skills/                  # agent skills (DESIGNER.md, DEVELOPER.md)
├── scripts/                 # utility scripts
├── android/                 # native Android project
├── app.json                 # Expo config
├── eas.json                 # EAS build/config
├── package.json
├── AGENTS.md                # agent instructions
└── README.md                # this file
```

---

## Results and Findings

**Current, verifiable results (this repo, app v1.0.0):**

- Live monitoring + canonical 8-part system health.
- Exact 1–600 W appliance recommendation; safe **OK to use / Not advisable**; mandatory >7 W registration.
- Online-gated notifications; **Device Offline**; alert email; offline reminders; vibration.
- Rolling analytics + **CSV/PDF**; scrollable charts; pinned axis; **0–160 W**; default 7-day report.
- Read-only **2-screen admin**; admin RLS + SECURITY DEFINER fleet RPCs; pinned light + English.
- **Quality:** `typecheck` clean; `eslint` clean; **63 suites / 1033 tests**; User Manual v1.1 synced.
- **Goal alignment:** **SDG 7**.

**Research results.** Usability measured with **SUS**; prototype evaluated in **Sto. Niño, Manolo Fortich, Bukidnon**. **SUS score, participant counts, statistical results, and figures are in the manuscript — not asserted here.** *(Add paper link + metrics when public.)*

---

## Documentation

- [User Manual](docs/USER-MANUAL.md) — setup, screens, everyday use; **v1.1**; household-only (no admin guide).
- [Build Plan](docs/buildplan.md) — product scope and system plan.
- [Known Issues](docs/ISSUES.md) — current bugs, fixes, verification notes.
- [UI Standards](docs/UI-STANDARDS.md) — visual and interaction rules.
- [Recommendations](docs/RECOMMENDATIONS.md) — engineering/product follow-ups.
- [Implementation Notes](docs/implementation-plan/) — subsystem design documents.
- [Project Site](https://team-adlawatt.github.io/AdlaWatt/) — GitHub Pages landing (publishes from `development`; **not merged**).

---

## FAQ

### What is AdlaWatt?

AdlaWatt is an IoT-based transportable off-grid solar backup power system with an ESP32-S3 monitor and a mobile app for real-time energy monitoring, appliance recommendations, notifications, and outage planning.

### How does AdlaWatt monitor solar and battery data?

An ESP32-S3 reads voltage, current, and temperature sensors, sends readings to Supabase, and the app displays live battery, solar, load, and system-health data.

### What appliances can AdlaWatt power?

Compatible household appliances up to **600 W total** through the built-in AC outlet. High-power appliances such as air-conditioners, washing machines, and electric stoves are excluded. The app compares remaining energy, battery voltage, and appliance **exact** power draw to label items **OK to use** / **Not advisable**; new loads above 7 W require mandatory registration.

### Is AdlaWatt available for purchase?

No. AdlaWatt is an academic capstone prototype in development and is not a commercial product.

### Is the AdlaWatt source code open source?

The repository is publicly viewable, but **no open-source license is specified**. Reuse, redistribution, or modification requires permission from the authors. *(If a license is added, see **License**.)*

### Where was AdlaWatt built?

Developed by the **AdlaWatt Research and Development Team** at **Northern Bukidnon State College**, Bukidnon, Philippines. Prototype evaluated in **Sto. Niño, Manolo Fortich, Bukidnon**.

---

## Changelog

### Latest Changes

> Changelog entries describe implementation changes, including additions beyond the manuscript scope.

- **README restructure** — academic front-door order; added Abstract, Background & Objectives, Methodology, Data Availability, Reproducing the Results, Results, Team & Acknowledgments, Citation, Contact.
- **User Manual v1.1** — in-app + `docs/USER-MANUAL.md` synced; OTA-published.
- **Notifications** — hardware + *Monitoring Data Stale* gated to **Online**; **Device Offline**; **alert-only email**; offline reminders; vibration.
- **Electronics** — **single exact wattage (1–600 W)**; **mandatory plug-in registration** >7 W; canonical **8-component** naming; catalog + custom + archive.
- **Analytics** — rolling **Daily/Weekly/Monthly/Yearly**; **Generate Overall Report**; manual From/To; CSV/PDF; **share sheet + Device storage + Open file**; scrollable charts; **0–160 W**.
- **Admin Dashboard** — **2 read-only screens** (Analytics + Users); admin RLS + SECURITY DEFINER fleet RPCs; pinned light + English; no bell/export/editing.
- **Bukidnon weather snapping**, **4-day** + **5-day** forecasts, **appliance catalog**, **battery model**, **self-hosted auth**, **EN/FIL/CEB**, **17-chart CSV/PDF analytics**.

---

## Team and Acknowledgments

**AdlaWatt Research and Development Team** — developers:

- **Francis Adrian Idul** — Programmer
- **Rhics T. Geonzon** — Documenter
- **Troy M. Rojo** — Data Analyst

(order matches in-app About Us; roles per `src/app/dashboard/about-us.tsx`.)

**Affiliation.** Northern Bukidnon State College, Bukidnon, Philippines. Academic capstone project. **School / program / academic year:** *(TBD — confirm exact program + year).*

**Adviser.** *(TBD — adviser name.)*

**Panel.** *(TBD — panel member names.)*

**Evaluation field.** Single prototype evaluated in selected households in **Sto. Niño, Manolo Fortich, Bukidnon**.

**Acknowledgments.** *(Funders / partners / support — TBD.)* Northern Bukidnon State College; households in Sto. Niño for field evaluation; open-source libraries (Expo, React Native, Supabase, react-native-gifted-charts, jsPDF, expo-print); ESP32-S3 ecosystem; OpenWeatherMap; AgentMail.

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

*Manuscript year July 2025; repo copyright 2026. **CITATION.cff** not added; create when fields are finalized.*

---

## License

This project is an academic capstone project with **no open-source license specified**. The repository is publicly viewable, but **no reuse, redistribution, or modification without permission from the authors**; do not assume commercial use, redistribution, or modification rights.

**No `LICENSE` file is currently present.** If you intend a license (e.g., MIT/Apache-2.0/CC), add a `LICENSE` file and update this section; until then, treat all rights as reserved.

Copyright © 2026 AdlaWatt Research and Development Team.

---

## Contact

- **Issues / support:** [GitHub Issues](https://github.com/Team-AdlaWatt/AdlaWatt/issues) *(preferred for bugs/reproducibility).*
- **In-app:** Menu → About Us → contact; household help: `docs/USER-MANUAL.md` §15.
- **Institutional email:** *(TBD — provide Northern Bukidnon State College contact.)*
- **Maintainers:** AdlaWatt Research and Development Team (see [Team and Acknowledgments](#team-and-acknowledgments)).

No commercial support; academic capstone.

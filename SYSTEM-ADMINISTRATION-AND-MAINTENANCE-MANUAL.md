# AdlaWatt System Administration and Maintenance Manual (Existing-System Draft)

**Basis:** Scanned from the current AdlaWatt repository/system only.  
**Rule used:** Only existing components, screens, services, configs, and documented procedures are included. Items not found in the repo/system are not added.

---

## Page 1 — Cover / System Overview (Panel)

### Panel 1A: System Identity
- **Project title:** AdlaWatt: An IoT-Based Off-Grid Solar Backup Power System with Real-Time Energy Monitoring and Appliance Recommendation
- **System type:** Transportable off-grid solar backup system with ESP32-S3 monitoring and an Expo/React Native mobile app.
- **App name/version (existing):** AdlaWatt, `v1.0.0` (`package.json`, `app.json`)
- **Purpose (existing):** Monitor battery/solar/load/temperature data, show safe appliance use (`OK to use` / `Not advisable`), send alerts, and provide historical reports.
- **Scope limit (existing):** Backup power only; compatible loads up to 600 W; not a grid replacement.

### Panel 1B: Main Users (Existing)
- **Household User:** Uses the mobile app (dashboard, electronics, analytics, notifications, components, activity logs, menu/manual/settings).
- **Admin (role-gated):** Read-only in-app admin dashboard (`/admin`, `users.role = 'admin'`) with **Analytics** and **Users** tabs only.

---

## Page 2 — System Requirements (Existing)

### Panel 2A: Hardware / Physical System (Existing)
- **Solar/Power:** 100W Jinko monocrystalline solar panel, 30A PWM charge controller, 12V battery bank (ZENOVA 30Ah x2 parallel, 60Ah), 1500W inverter, AC outlet (600W compatible-load limit).
- **IoT/Monitoring (canonical 8):** ESP32-S3, INA226 Solar, INA226 Load, DS18B20, DHT11, Relay Module 5V 1 Channel, SPI TFT Display, 5V DC Fan.
- **Firmware files in repo:** `integrated_firmware.ino`, `AdlaWattDisplay.h`, `AdlaWattLogo.h`, `AdlaWattQRCode.h`, `firmware/` folder.

### Panel 2B: Software / Services (Existing)
- **Mobile app:** Expo 57, React Native 0.86, Expo Router, TypeScript.
- **Backend:** Supabase (PostgreSQL, Auth, Realtime, Edge Functions, Storage).
- **Weather:** OpenWeatherMap API (current + forecast; Bukidnon weather data file exists in `src/data/weather.json`).
- **Charts/Reports:** `react-native-gifted-charts`, `jspdf` (web), `expo-print` (native), CSV/PDF export.
- **Alert email:** Supabase Edge Function `send-alert-email` (AgentMail proxy).
- **Build/Release:** EAS (`eas.json`), Expo Updates OTA (`app.json`), GitHub Actions (`.github/workflows/android.yml`, `pages.yml`).

### Panel 2C: Development / Admin Tools Needed (Existing)
- Node.js + npm
- Expo/EAS CLI (for dev/build workflows)
- Android Studio / Android device (for Android run/build testing)
- Supabase project + Supabase CLI (for migrations/functions/secrets)
- OpenWeatherMap API key
- AgentMail key (for alert-email function)

---

## Page 3 — System Architecture (Existing)

### Panel 3A: Power Flow
- Solar panel -> charge controller -> 12V battery bank -> inverter -> AC outlet (for compatible appliances up to 600W).

### Panel 3B: Data Flow
- ESP32-S3 reads sensors (INA226 solar/load, DS18B20, DHT11) and system status.
- ESP32-S3 sends telemetry to Supabase (`monitoring`, history stored in `monitoring_history`).
- Mobile app reads live/historical data from Supabase (Realtime + queries).
- App shows dashboard cards, recommendations, notifications, analytics, and reports.

### Panel 3C: Key App Modules (Existing)
- `src/app/` screens (auth, onboarding, dashboard, admin)
- `src/services/` (monitoring, recommendation, notifications, analytics, auth, weather, admin, etc.)
- `src/context/` (Auth, Monitoring, Theme, Settings, CriticalWarning)
- `supabase/migrations/` (DB schema/policies changes)
- `supabase/functions/send-alert-email/` (alert email function)

---

## Page 4 — Installation and Configuration (Existing)

### Panel 4A: Mobile App Setup (Local)
1. Clone/open the repository.
2. Create `.env.local` in project root (do not commit secrets).
3. Set required variables (names used by system): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`, `EXPO_PUBLIC_OWM_KEY`, `EXPO_PUBLIC_AGENTMAIL_LOGO_URL`.
4. Install dependencies: `npm install`.
5. Start app: `npm start` (or `npm run start:lan` / `npm run start:tunnel` as needed).
6. Run Android: `npm run android`.

### Panel 4B: Supabase Setup (Existing)
1. Use a Supabase project.
2. Apply repository migrations in `supabase/migrations/` to the project.
3. Configure Edge Function secret: `AGENTMAIL_API_KEY` (Supabase secret).
4. Deploy function: `supabase functions deploy send-alert-email`.
5. Confirm storage buckets used by system exist: `email-assets`, `appliance-images`.
6. Do **not** use `supabase db push --include-all` (project rule in repo docs).

### Panel 4C: Build / Update Configuration (Existing)
- **EAS profiles:** `development`, `preview`, `preview-small`, `production` (`eas.json`).
- **Android package:** `com.teamadlawatt.adlawatt` (`app.json`).
- **OTA updates:** Expo Updates configured (`app.json`, runtimeVersion/update URL present).
- **CI checks:** GitHub Actions Android workflow runs `npm ci`, typecheck, lint, Jest.

### Panel 4D: Installation Verification (Existing Checks)
- `npm run typecheck`
- `npx eslint .`
- `npx jest --ci`
- Manual app checks: sign-in, dashboard live/stale behavior, electronics registration, notifications, analytics export, admin role access.

---

## Page 5 — System Administration (Existing)

### Panel 5A: Administrator Roles / Access
- **Household user admin tasks (in-app):** manage own account/profile/preferences, manage electronics, view logs/notifications/reports.
- **System admin role (in-app):** account with `users.role = 'admin'` opens `/admin` dashboard (read-only).
- **Admin dashboard access rule:** non-admin users are redirected away from admin; signed-out users go to login (role guard exists).

### Panel 5B: Admin Dashboard Panels (Existing, Read-Only)
- **Analytics tab:** fleet-wide monitoring/aggregates (no user PII in fleet RPC responses as documented).
- **Users tab:** user list and per-user detail (account + live system + 24h/7d/30d summary/charts).
- **Controls present:** tab switch, pull-to-refresh/polling, Log Out/Exit.
- **Not present by design:** no editing, no export, no admin notification bell.

### Panel 5C: User / Account Administration (Existing)
- User registration/login via Supabase Auth (email/password and Google sign-in flow exists).
- Password reset flow exists (`forgot-password`, auth callback).
- Username/email/profile update flow exists in Menu/Account Profile (with confirmation/password checks in UI flow).
- Admin access is role-based (`users.role`), not a separate admin account system.

### Panel 5D: Data / Service Administration (Existing)
- **Supabase tables used by app (core):** `users`, `monitoring`, `monitoring_history`, `electronics`, `notifications`, `activity_logs`, `components`.
- **Edge Function:** `send-alert-email` handles server-side AgentMail send (API key not in app).
- **Storage:** `appliance-images` (custom electronics photos), `email-assets` (email logo).
- **Realtime:** used for monitoring/components/notifications-related live updates.

---

## Page 6 — Security (Existing)

### Panel 6A: App / Access Security
- Supabase Auth session-based access.
- Route/layout guards for signed-in dashboard and admin role.
- Admin dashboard is read-only in UI and uses admin-checked data access (RLS/RPC as implemented).
- No secrets committed in code; environment variables used for Supabase/OpenWeather/AgentMail config.

### Panel 6B: Data Security Controls (Existing)
- Row-level security (RLS) migrations/policies exist in `supabase/migrations/`.
- Admin RLS/RPC support exists for admin monitoring/analytics access (migration files present).
- Edge function requires authenticated caller (JWT check in function code).
- Email provider key is stored as Supabase secret (`AGENTMAIL_API_KEY`), not in client app.

### Panel 6C: Operational Security Rules (Existing/Documented)
- Do not expose `.env.local` or API keys.
- Do not store passwords/API keys in source.
- Keep admin role assignment controlled in database (`users.role`).
- Use HTTPS endpoints (Supabase/OpenWeather/AgentMail).

---

## Page 7 — Maintenance (Existing)

### Panel 7A: Routine Checks (Admin/Developer)
- Check app can start and authenticate (`npm start`, login flow).
- Check live monitoring updates and device online/offline behavior.
- Check notifications appear for alert conditions (when device is online, per system rule).
- Check analytics charts load and CSV/PDF export works.
- Check admin dashboard loads for admin account only.

### Panel 7B: Software Maintenance (Existing Workflow)
- Update dependencies/code in repo and run checks:
  - `npm run typecheck`
  - `npm run lint`
  - `npx jest --ci`
- Android CI workflow runs the same verification on push/PR.
- Build/release through EAS profiles; OTA updates configured for JS updates.

### Panel 7C: Data / Device Maintenance (Existing)
- Monitor `monitoring` freshness (`last_seen`) and device status.
- Verify ESP32 telemetry is posting to Supabase (when hardware is deployed).
- Verify sensor/component status cards (8 canonical parts) reflect expected state.
- Review Supabase function logs/errors for `send-alert-email` when email alerts fail.

### Panel 7D: Suggested Maintenance Schedule (Based on Existing System)
- **Daily (when in use):** check dashboard connectivity, device online status, battery/load alerts.
- **Weekly:** review notifications/activity logs, test report export (CSV/PDF), confirm weather card loads.
- **Before release/update:** run typecheck/lint/tests; verify Android build/OTA config.
- **As needed:** apply Supabase migrations/function updates; rotate keys/secrets in Supabase/EAS env (not in repo).

---

## Page 8 — Backup and Recovery (Existing / Available)

### Panel 8A: What Needs Backup (Existing Assets)
- **Source code/config:** GitHub repository (code, migrations, workflows, docs).
- **Database/data (Supabase):** `users`, `monitoring`, `monitoring_history`, `electronics`, `notifications`, `activity_logs`, `components`.
- **Storage files (Supabase):** `appliance-images`, `email-assets`.
- **Build/config artifacts:** `app.json`, `eas.json`, `package.json`, migration files, edge function code.
- **User-exported reports:** CSV/PDF analytics reports generated from app.

### Panel 8B: Backup Procedures (Existing Practical Methods)
1. **Code backup:** push/merge changes to GitHub repository (versioned source).
2. **Database backup:** use Supabase project backup/export tools (platform-managed/project admin action).
3. **Storage backup:** download/export stored bucket files from Supabase Storage as needed.
4. **Report backup:** export CSV/PDF from Analytics screen and save/share to device storage.
5. **Config backup:** keep env var names documented; store secret values securely outside repo.

### Panel 8C: Recovery Procedures (Existing Practical Methods)
1. **App/code recovery:** clone repo, reinstall dependencies (`npm install`), restore `.env.local` values, run app.
2. **Database recovery:** restore Supabase project data using Supabase backup/restore tools; re-apply migrations only as appropriate.
3. **Function recovery:** re-set `AGENTMAIL_API_KEY` secret and redeploy `send-alert-email`.
4. **App data display recovery:** on reconnect, app reloads live data; if offline, dashboard can show last cached monitoring reading (local cache behavior exists).
5. **Build recovery:** rebuild using EAS profile or use existing OTA/update channel configuration.

---

## Page 9 — Troubleshooting Guide (Existing Behaviors)

| Problem (Existing) | Possible Cause (Based on system) | Recommended Solution (Existing action) |
|---|---|---|
| Dashboard shows **Device Offline** / stale readings | ESP32 not sending data, unit offline, no recent `last_seen`, or phone/network issue | Check phone internet; check AdlaWatt unit power/Wi-Fi; wait for heartbeat/update; confirm monitoring row updates in Supabase. |
| User cannot sign in / cannot proceed after signup | Wrong credentials, unconfirmed email, or reset/auth flow incomplete | Verify username/email/password; confirm email link; use Forgot Password flow; retry after throttling/cooldown. |
| Weather card not loading or shows unavailable | No location permission/GPS issue, OpenWeather request failure, or no internet | Allow location permission, enable internet/GPS, refresh dashboard; confirm `EXPO_PUBLIC_OWM_KEY` is configured. |
| New appliance load is not counted in recommendations | Load >7W detected but not registered (mandatory registration flow) | Open Electronics and complete mandatory registration (name, exact watts, area; optional photo) so tracking/recommendation is accurate. |
| Alert email not received | Email notifications off, not an alert-type event, device offline (hardware alerts gated), or Edge Function/AgentMail config issue | Turn on Email Notifications in preferences; confirm event is alert type; ensure device is online; check `AGENTMAIL_API_KEY` secret and `send-alert-email` deployment/logs. |
| CSV/PDF report export fails or empty output | No data in selected range, export/share error, or mobile storage/share handling issue | Select a valid date range with data; retry export; on mobile use share/save/open options; on web check browser download. |

---

## Page 10 — Admin/User Panel Map (Existing Screens)

### Panel 10A: Auth & Entry Panels
- **Splash/Opening:** app startup entry.
- **Login:** username/email + password, Google sign-in, forgot password link.
- **Register:** account creation + terms agreement + email confirmation flow.
- **Forgot Password:** recovery email request/reset flow.
- **Onboarding:** first-run walkthrough (skip/proceed).

### Panel 10B: Household Dashboard Panels
- **Dashboard Home:** live battery/solar/load/weather/status cards, advisories, quick monitoring.
- **Electronics:** selected electronics, safety recommendation (`OK to use`/`Not advisable`), mandatory plug-in registration, catalog/custom/archive actions.
- **Analytics:** Solar/Load/Battery activity charts, date/frequency controls, Generate Overall Report (CSV/PDF).
- **Components:** 8 component status cards (Active/Inactive; ESP32 offline affects display logic).
- **Notifications:** alert/normal notifications, filters, mark-as-read, pagination.
- **Activity Logs:** user/system activity history (separate from notifications).
- **Menu:** account profile, add device (BLE provisioning), preferences, user manual, components, activity logs, about us, logout/exit.
- **Add Device:** BLE provisioning flow for device Wi-Fi/setup (monitor assignment + BLE status handling).
- **Preferences:** theme/font/language/vibration/email notification settings.
- **User Manual:** in-app manual screen.
- **About Us:** project/team info.

### Panel 10C: Admin Panels (Existing, Role-Gated)
- **Admin Analytics:** fleet monitoring summaries/charts (read-only).
- **Admin Users:** user directory + selected user detail modal (read-only).

---

## Page 11 — Verification & Evidence (Existing)

### Panel 11A: Commands (Existing)
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint
- `npx jest --ci` — tests
- `npm run check:env` — env check script
- `npm run verify:monitoring` — monitoring schema verification script
- `npm run bench:monitoring` — monitoring fetch benchmark script

### Panel 11B: Existing Documentation Sources
- `README.md`
- `docs/USER-MANUAL.md`
- `docs/buildplan.md`
- `docs/UI-STANDARDS.md`
- `docs/ISSUES.md`
- `docs/TODO.md`
- `docs/RECOMMENDATIONS.md`
- `SYSTEM-STATUS.md`

### Panel 11C: Final Note (Scope Control)
- This draft includes **only** features/components/procedures found in the current repository/system.
- No unimplemented backup automation, no non-existent server panels, and no non-existent deployment tools were added.

# Dashboard screen has clean and consistent UI

> **Canonical sizing:** Dashboard screen rendered at `FontSizeOption.Medium`
> (`scale = 1`) is the app-wide standard. Shared `DashboardMedium`, `Type`,
> `Spacing`, `Radius`, `Card`, `Touch`, `Bar`, `Control`, `Field`, `OptionRow`,
> `Sheet`; `AppText` + `useTypography` inherit `Medium`. `Small`/`Big` scale
> relative; colors/font-family/order unchanged. `src/constants/dashboardMedium.ts`.

> Scope: `src/app/dashboard/index.tsx` (Dashboard screen) and dashboard components.
> Keep the existing clean, consistent card language; remove redundant/duplicated
> UI; make titles readable; **colors unchanged**; section order/flow preserved.

## Principles

- **Clean & consistent.** Reuse established card shell/rhythm: `borderRadius:16`,
  `borderWidth:2`, `padding:14`, `gap:10`, full width; header = 40×40 icon chip +
  title + value; section tags; consistent pills; `4/8` spacing. Match `PvCard`,
  `BatteryStatusCard`, `AcLoadCard`, `WeatherCard`, `MetricCardShell`.
- **No redundancy.** A status/fact appears in exactly one place.
- **No unnecessary text.** Drop labels restating the obvious.
- **Minimal badges.** Keep only meaningful status pills. **No forecast pills.**
- **Bold titles only.** Nothing else boldened; no font/color change.
- **Navbar (top + bottom) sized like dashboard UI; colors unchanged.**
- Don't restyle unrelated cards; don't reorder sections.

## Sources of truth

- `docs/UI-STANDARDS.md`
- `skills/DESIGNER.md`, `skills/DEVELOPER.md`
- `src/constants/sizing.ts` (`Bar`, `Touch`, `Type`, `Card`, `Sheet`,
  `getScreenPadding`, …) + `src/constants/theme.ts` (`Spacing`, `Radius`, …)
- `src/components/dashboard/MetricCardShell.tsx`
- `src/services/typography.ts`, `src/components/ui/AppText.tsx`
- Bold-title reference: `src/components/ActivityLogCard.tsx` `styles.title`

## What this change did

1. **Removed Live System Flow card.** No `<LiveSystemFlowCard/>`, no
   `LiveSystemFlowCard.tsx`, no `focusedNode`/`setFocusedNode`, no `FlowNode`.
   `systemFlow` service kept (`PowerHeadroomCard`, `BatteryStatusCard`,
   `AcLoadCard`, `SystemAdvisoryBanner`, `electronics.tsx`).
2. **Weather Monitoring → Next 4 days: no pills.** Removed solar-outlook pill
   (`High`/`Moderate`/`Low`) and `HOT`/`COLD`. Keep day layout, icon, temps,
   `peakDescription`/`peakSubtext`, `isPeakDay`; keep `solarOutlook`/`tempFlag`
   **data** (footer `formatForecastSummary`, accessibility).
3. **Weather header: removed weather status pill.** Condition stays in header
   icon + `Today` inline pill. Keep error handling.
4. **Battery Bank.** Title `Battery Bank` (removed `(2×30Ah = 60Ah)`).
   `usableWh`/`BATTERY_RESERVE_WH` unchanged.
5. **Card titles follow Activity Log; not forced.** `styles.title` uses
   `color: colors.text` + `fontWeight` rendering `Inter_700Bold` (Activity Log
   `"700"`). Title only; no fontSize/color change; no `"bold"`/extra.
6. **Upper navbar.** Removed online/offline pin. Result: **logo · username ·
   profile · notification bell**. Logo `adlawatt-logo.png` kept, `contain`, scaled
   `30×26`→`36×32`. Sizing via `Bar.appBar`56, `Card.padding`16, `Touch.target`48,
   `Touch.icon`24, `Type.caption`, accent `3`, gap `8`, avatar `40`. Colors kept.
7. **Lower navbar.** `Bar.bottomNav`64, `Bar.bottomNavIcon`24, `Touch.target`48,
   `space-evenly`, accent `3`, label `11` + `600`→active `700`, `colors.bar.*`
   kept. Shared `Bar`/`Touch`.

## Font weight

`AppText` maps `fontWeight`→bundled file (`src/services/typography.ts`).
`DesignWeight` now includes `"800"` & `"900"`. `bundledFile()` renders **bold**
for `"600"|"700"|"800"|"900"|"bold"`. **`"800"` now → `Inter_700Bold`** (was
`Inter_400Regular`), matching Activity Log `"700"`. No font change; not forcing.

## Checks

- `tsc --noEmit`; Jest `DashboardCards`, `WeatherAndActivityCards`, `systemFlow`,
  `systemAdvisories`, typography/navbar.
- Removed strings absent: `Live System Flow`, Weather header pill,
  Next-4-days `statusPill`, `High`/`Moderate`/`Low` pills, `HOT`/`COLD`,
  navbar `Online`/`Offline`, `2×30Ah = 60Ah`.
- WCAG 2.2 AA: contrast, `Touch.target≥48`, `Type.min:12` (+11 tab), not
  color-only, `accessibilityLabel`s, no layout regressions; order unchanged.

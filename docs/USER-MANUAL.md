# AdlaWatt User Manual

> **Version:** 1.1 — matches app version 1.0.0
> **Last updated:** December 2026
> **Language:** English (Filipino and Cebuano in-app translations cover screen labels; this guide is English-only)
> **Scope:** Operating the AdlaWatt mobile app. Physical installation and wiring of the solar box are covered by the separate hardware setup guide from the research team.

---

## Table of Contents

1. [What Is AdlaWatt?](#1-what-is-adlawatt)
2. [Quick Start: Your First 5 Minutes](#2-quick-start-your-first-5-minutes)
3. [Creating an Account](#3-creating-an-account)
4. [Signing In](#4-signing-in)
5. [Resetting a Forgotten Password](#5-resetting-a-forgotten-password)
6. [Dashboard: Reading Your System](#6-dashboard-reading-your-system)
7. [Electronics: What Can I Safely Use?](#7-electronics-what-can-i-safely-use)
8. [Analytics & Reports](#8-analytics--reports)
9. [Notifications](#9-notifications)
10. [Activity Logs](#10-activity-logs)
11. [Components: Checking System Health](#11-components-checking-system-health)
12. [Menu: Account, Add Device, and Preferences](#12-menu-account-add-device-and-preferences)
13. [Troubleshooting and FAQs](#13-troubleshooting-and-faqs)
14. [Glossary](#14-glossary)
15. [Safety, Limits, and Support](#15-safety-limits-and-support)

---

## 1. What Is AdlaWatt?

AdlaWatt is a transportable, off-grid solar backup power system for households. A solar panel collects sunlight, a battery inside a lockable enclosure stores the energy, and a built-in AC outlet supplies backup electricity to everyday electronics during power interruptions.

The mobile app is your window into the system. It shows:

- Live battery level, voltage, stored energy, and estimated time remaining
- Incoming solar power and 5-day solar outlook
- Current electronics load and depth-of-discharge safety status
- Solar panel and interior temperatures
- Smart electronics recommendations based on your remaining battery
- Notifications, activity history, and exportable energy reports

AdlaWatt is a **backup power source only**. It is not a replacement for the electrical grid.

<!-- SCREENSHOT: annotated Dashboard overview with callouts for battery gauge, solar card, load card -->

---

## 2. Quick Start: Your First 5 Minutes

Follow these steps the first time you open the app:

1. **Create your account.** Open the app, tap **Create Account**, enter a username, email, and password, agree to the Terms and Conditions, then tap **Create Account**. See [Section 3](#3-creating-an-account).
2. **Confirm your email.** Check your inbox for the confirmation link and tap it. You cannot sign in until your email is confirmed.
3. **Sign in.** Enter your username or email and password, then tap **Sign In**. See [Section 4](#4-signing-in).
4. **Read your battery.** On the Dashboard, look at the battery gauge at the top. It shows your current battery percentage and whether the battery is Charging, Discharging, or Idle.
5. **Check one electronics item.** Open the **Electronics** tab. A badge of **OK to use** means safe; **Not advisable** means wait for more charge. See [Section 7](#7-electronics-what-can-i-safely-use).

That is enough to start monitoring. The rest of this manual explains each screen in detail.

---

## 3. Creating an Account

1. On the welcome screen, tap **Create Account**.
2. Fill in the three fields:
   - **Username** — 3 to 30 characters; letters, numbers, and underscores only.
   - **Email Address** — must be valid; confirmation and alert emails go here.
   - **Password** — 8 to 72 characters. Tap the eye icon to preview what you typed; the preview hides automatically after 5 seconds.
3. Check the box to agree to the **Terms and Conditions** (tap the link to read them first).
4. Tap **Create Account**.
5. A **Check your email** message appears and stays on screen. Open your inbox, find the AdlaWatt confirmation email, and tap the link inside.
6. Return to the app and tap **Continue to Sign In**.

**If the email does not arrive:** check spam first, then tap **Resend confirmation email**. Resends are throttled — if you just requested one, wait about a minute before trying again. You can also tap **Use a different email address** to restart with a corrected address.

**Tip:** you can also register or sign in with **Continue with Google** instead of a password.

<!-- SCREENSHOT: Register screen with field callouts -->

---

## 4. Signing In

1. Enter your **username or email** and your **password**.
2. Tap **Sign In**.
3. If your email is not confirmed yet, the app will tell you to confirm it first (see Section 3, step 5).

**If sign-in fails:** the most common causes are a wrong password, an unconfirmed email, or no internet connection. The error message on screen tells you which one — follow what it says, then retry. After too many rapid attempts the app briefly locks further tries; wait a moment and try again.

**Staying signed in:** the app keeps you signed in between sessions. To switch accounts or secure a shared phone, sign out from the Menu (see [Section 12](#12-menu-account-add-device-and-preferences)).

<!-- SCREENSHOT: Login screen with Google button and Forgot Password link callouts -->

---

## 5. Resetting a Forgotten Password

1. On the Sign In screen, tap **Forgot Password?**
2. Enter your account **email** and tap **Send Recovery Link**.
3. Open the recovery email and tap the link. It opens the Reset Password screen directly and verifies the link there.
4. If the link is valid, you will see **Email Confirmed**. Either tap **Continue to Account** or expand the password form to set a new password immediately.
5. Enter the new password twice and tap **Update Password**.

**If the link does not work:** links expire. Request a fresh one from the same screen. Recovery emails are throttled like confirmation emails — wait a bit before resending, and check spam.

---

## 6. Dashboard: Reading Your System

The Dashboard is the home screen. It updates in real time whenever the AdlaWatt unit has internet. Data arrives every few seconds; if readings freeze, see [Section 13](#13-troubleshooting-and-faqs).

### Battery section

- **Battery gauge** — your state of charge as a percentage, animated as it changes.
- **Battery status** — *Charging* (solar is filling the battery), *Discharging* (electronics are drawing power), or *Idle*.
- **Voltage** — current battery voltage in volts.
- **Watt-hours + time remaining** — stored energy and the estimated runtime at the current load, e.g. `7h 45m`.
- **Depth of discharge (DoD)** — *Safe* means normal use; *Unsafe* means the battery is drained past its healthy limit and needs recharging immediately.

**The 20% rule.** Treat **20% battery as your empty line** for daily use. The battery keeps a 151.2 Wh safety reserve (20% of its 756 Wh capacity) that the app never counts as usable. Electronics advice, alerts, and the DoD status all follow this rule: at or below 20%, the system considers the battery unsafe for further loads.

### Solar section

- **Solar input** — incoming power in watts right now.
- **Solar status** — *Low*, *Moderate*, or *High*.
- **Details** - solar voltage, current, and total energy harvested (Solar Yield).
- **Weather card** — current temperature, conditions, and location for your area (needs location permission), refreshing about every 10 minutes. Within 10 km of a configured Bukidnon point, the app uses that point's exact coordinates for both current weather and forecast and shows a local location label. Outside coverage, it shows a notice and uses your raw GPS location.
- **5-day solar outlook** — groups the forecast into daily summaries with a solar outlook (High / Moderate / Low) and names the best sun day. Use it to plan high-draw electronics use on sunny days and conserve when a low-sun stretch is coming. The 4-day rows show condition, high temperature in Celsius, daily max feels-like temperature, and solar outlook without rain-chance percentages.

### Load, temperature, and device

- **Current load** — what connected electronics are drawing right now, in watts.
- **Temperatures** — solar panel and interior, each rated *Nominal*, *Elevated*, *High*, or *Critical*, including *Critical (rapid rise)* and *Critical (sensor fault)*. *Critical* triggers an alert — check the unit when safe. A failed sensor shows **Sensor fault**; other unavailable readings show `--`.
- **Device status** — *Online* (fresh heartbeat within the last 10 seconds) or *Offline* (no heartbeat for over 10 seconds — see troubleshooting).

### Dashboard navigation

Use the **Electronics** tab for electronics recommendations and setup. The top bar shows a notification bell with an unread-count badge — tap it to open Notifications.

<!-- SCREENSHOT: Dashboard with numbered callouts per card -->

---

## 7. Electronics: What Can I Safely Use?

Open the **Electronics** tab to see household electronics with a safety badge computed from your live battery:

- **OK to use** — the electronics item is within your safe energy budget (includes light "use with care" cases).
- **Not advisable** — blocked: battery unsafe, peak draw over the charge-scaled limit, or the electronics item would drain too much per hour. Recharge first or pick a lighter electronics item.

Each row shows exact watts (e.g. `75W`; no min/max range) and estimated runtime from your usable energy.

### 7.1. Plug-in detection and mandatory registration

The outlet watches for new loads. When something starts drawing more than **7 W**, the app opens the **Electronics Detected (> 7W)** panel, marked **Mandatory • Cannot Skip**. Registration is required — it keeps the plugged-in list, recommendations, and reports accurate.

1. The panel opens on the **Detected** tab with the watts the outlet measured.
2. Enter the electronics **name**, **exact watts**, and **area** (pick one or type your own).
3. Optionally add a photo: **Upload Photo** (gallery) or **Take Photo** (camera).
4. Tap **Save & Track Electronics**.

If several plug-ins are waiting, the panel shows `1 of N waiting` and moves to the next item after each save. **Minimize (Auto-returns in 10s)** hides the panel for 10 seconds, then it returns automatically. While entries are still pending, a red **N Mandatory Entry Pending** banner stays on the Electronics screen with **Open Now**.

The panel has three tabs: **Detected**, **Recent**, **Catalog**. **Recent** lists electronics you already registered, newest first. Tap a recent item instead of typing it again — no re-entry. But a recent item can be added only if its watts match what's now plugged in: within a small tolerance (a little higher or lower), and its watts are still inside the current load detected. If the watts don't match, **Save & Track Electronics** stays disabled. Capacity + advisable checks still apply. Re-adding a recent item re-selects it (no duplicate).

If the item is already in the catalog, switch to the **Catalog** tab: its watts and area are filled in and read-only.

### 7.2. Picking electronics from the catalog

1. Open the **Electronics** tab and tap **Select Electronics**.
2. A selection modal appears with the electronics catalog — scroll through it.
3. Use the **search box** to find electronics by name instead of scrolling.
4. Tap the boxes to select what you plan to use; tap again to deselect.
5. Tap **Add**. The modal closes and your picks are now rated advisable or not advisable.

**Why selection matters:** the boxes' selection circles mark what you plan to run. Selection feeds the Electronics recommendations — and a safety alert if your combined selected load exceeds the safe limit while the battery is at 20% or below.

### 7.3. Adding a custom electronics item

If your electronics item is not in the catalog:

1. In the selection modal, tap **Add Custom** (if you have no customs yet, the empty state points you to the same button).
2. A form modal appears. Enter the electronics **name** and **exact wattage** in watts — one value from 1 to 600, not a min/max range. Look the wattage up online (nameplate or manufacturer specs) — accurate numbers make the recommendation accurate.
3. Optionally attach a photo: tap the photo area, then **Choose from Library**, and pick an image from your files (5 MB maximum, photo-library permission required). It attaches when you save. Without a photo, the default AdlaWatt icon is used.
4. Tap **Add**. The electronics item registers and appears in your list, ready for recommendation.

### 7.4. Edit, archive, or delete (3-dot menu)

Each custom electronics box has a **3-dot icon** at its bottom-right. Tap it to open its menu:

- **Pen icon** — edit: a modal opens with the electronics item's info for editing.
- **Box icon** — archive: a Yes/No confirmation appears. Confirming moves the electronics item to the archives.
- **Trash icon** — delete: a Yes/No confirmation appears. Confirming permanently deletes it.

The menu closes by itself after about **3 seconds** if you tap nothing, or tap the dots again to close it.

### 7.5. Archives

1. Inside the selection modal, tap the **Archived** button (below the search box, showing how many items are archived).
2. The archived viewer opens: here you can edit, **unarchive**, or delete archived electronics.
3. Unarchiving returns the electronics item to the custom display.
4. To go back to the selection screen, tap the **Back** button in the footer.

### 7.6. Select all and reset

The selection modal footer has two bulk actions:

- **Select All** — selects every electronics item, catalog and custom.
- **Reset** — clears all selections.

### 7.7. Sorting the list

On the Electronics screen, use the two dropdowns to sort by **power level** and **area**, plus the advisability segments (which only show segments that actually contain electronics). Play with the combinations until the list shows what you need.

<!-- SCREENSHOT: Electronics list with badge, filter, and 3-dot menu callouts -->

---

## 8. Analytics & Reports

Open the **Analytics** tab to review history. The screen has four cards:

- **Solar Energy** — average solar input in watts, energy collected, peak output, peak sun, and charge start.
- **Load Energy** — average load in watts, energy used, peak load, and average voltage.
- **Battery Activity** — how often the battery charges, discharges, and idles.
- **Generate Overall Report** — view selection, date range, and export controls.

Each of the three chart cards has its own full-width **Daily / Weekly / Monthly / Yearly** toggle. Changing one card does not change the others. The ranges are rolling windows ending at the newest recorded sample: **Daily** = the last 24 hours, **Weekly** = the last 7 days, **Monthly** = the last month, and **Yearly** = the last year. The report card has the same four buttons; choosing one fills **From** and **To** for you, and you can still adjust either date by hand (dates cannot be in the future). Manual dates stay put when you switch the report button. The report starts on the last 7 days.

Charts are readable on a phone: swipe the graph sideways to scroll, the wattage axis stays pinned on the left, and the newest reading is on the right. The Solar and Load charts use a fixed 0–160 W scale.

### Exporting reports

1. Open the **Analytics** tab and go to the **Generate Overall Report** card.
2. Choose **Daily, Weekly, Monthly, or Yearly**, or set **From** and **To** yourself.
3. Tap **Export CSV** for spreadsheet data, or **Export PDF** for a formatted report.
4. Both exports mirror the four screen cards: Solar Energy, Load Energy, Battery Activity, and the report summary.
5. While an export runs, the buttons show **Preparing...** and then **Generating CSV…** or **Generating PDF…**; they stay locked to prevent duplicate files.
6. On phones the system share sheet opens so you can send or save the file (for example to Files or Drive). A confirmation panel then shows the filename, says it was saved to **Device storage**, and offers **Open file**. On web the file downloads directly.

**Note:** very long periods produce large PDFs; the PDF table shows the head of the range and points you to the CSV for the complete dataset.

<!-- SCREENSHOT: Analytics screen with section headers and Export buttons callouts -->

---

## 9. Notifications

Open the **bell icon** or Notifications screen to see what the hardware did:

- **Normal** (gray/info) — routine events: charging started, fully charged, solar input changed, device came online, device went offline.
- **Alert** (demands attention) — low battery (20% or below), unsafe depth of discharge, critical temperatures, stale or missing data while the unit is online, unsafe load while battery is low.

**Hardware alerts only work while the unit is online.** The app evaluates battery, temperature, load, and monitoring-stale alerts only while the unit reports **Online**. If the unit goes offline, those alerts pause; the **Device Offline** notification and the Dashboard Offline status tell you to check the unit instead of sending a stale-data alert.

### Phone tray, email, vibration, and reminder alerts

- **OS notification tray** — in-app notifications are also mirrored as Android status-bar banners and tray entries while the app is running (foreground or backgrounded). Force-closing the app stops mirroring; opening the app shows the full in-app list. Phone pop-ups follow the **Reminders** switch in Preferences: turning Reminders OFF stops the pop-ups while the in-app notifications are still kept.
- **Email notifications** (Menu → Preferences, default **ON**) send alert-type events to your account email with AdlaWatt branding. Turning it off stops emails only — in-app notifications are always kept. Hardware alerts email only while the unit is online.
- **Reminders** (Menu → Preferences, default **ON**) are phone banners scheduled on-device: a daily evening review nudge and a next-morning advisory when the forecast shows a low-sun stretch. They work fully offline and need no account or server.
- **Vibration** (Menu → Preferences, default **ON**) buzzes in a gentle pattern while unread alerts exist, and stops when you read them, when nothing is unread, or when you sign out.

### Managing the list

Filter by **type** (All / Normal / Alert) and **time** (All, Last Hour, Today, This Week, This Year). Tap a notification to mark it read, or use **Mark all as read**. The bell badge counts unread items. Pages navigate with Prev / Next.

**Not receiving emails?** Check spam, confirm the address in your profile, confirm Email Notifications is ON, and confirm the event was an *alert* (normal events never email).

<!-- SCREENSHOT: Notifications list with filter and mark-read callouts -->

---

## 10. Activity Logs

Activity Logs record **what you did** (sign-ins, electronics changes, settings updates) — not what the hardware did. That separation is deliberate: hardware events live in Notifications.

Filter by **type** (Info, Warning, Error, Critical) and **time range**, and page with Prev / Next. The Dashboard shows a recent-activity preview with a **View All** link to this screen.

---

## 11. Components: Checking System Health

The **Components** screen lists the nine parts currently installed in the unit with live **Active / Inactive** status and photos. The nine parts are **ESP32**, **INA226 Solar**, **INA226 Load**, **DHT11**, **DHT22**, **DS3231 RTC**, **Relay Module 5V 1 Channel**, **5V DC Fan**, and **SPI TFT Display**. If the ESP32 device is offline, **all** components show as Inactive.

**SPI TFT Display** on the unit:

- Shows **minimal live data from real-time monitoring** on the Dashboard.
- Includes a **QR code screen for downloading the app**.
- Includes a **Wi-Fi connection screen for connecting to Wi-Fi**.

Use it to answer "is the unit itself healthy?" If the Dashboard shows Offline but your phone has internet, check here: an Inactive controller or sensor points to a hardware-side problem (power, wiring, or Wi-Fi at the unit) rather than an app problem.

<!-- SCREENSHOT: Components grid with status callouts -->

---

## 12. Menu: Account, Add Device, and Preferences

Open the **Menu** tab.

### Account Profile

- **Username and email** — edit, then enter your **current password** to confirm and tap Submit. Changing the email sends a confirmation to the new address.
- **Password** — enter the current password plus the new password twice.
- **Log Out** — asks for confirmation first. On shared phones, always log out.

### Add Device

Menu → **Add Device** connects and sets up your AdlaWatt monitoring device.

1. Turn on **Bluetooth** and allow permission. Keep your AdlaWatt device **powered on and nearby**.
2. Tap **Scan for Devices**, then select your AdlaWatt device. Tap **Scan Again** if it is not listed.
3. Under **Wi-Fi Configuration**, enter **Network Name (SSID)** and **Wi-Fi Password**.
4. Tap **Send Configuration** and wait for **Configuration saved successfully**.

You can also use **Turn Off Bluetooth** on this screen after setup. If setup fails, check your Wi-Fi details and Bluetooth, then tap **Retry** or **Send Configuration** again. See Section 13 for troubleshooting.

### Preferences

Menu → **Preferences** opens a single dashboard-sized settings sheet.

- **Theme** — System, Light, or Dark.
- **Font Size** — Small, Medium, or Big. **Font Family** — Inter, Times New Roman, Roboto, Monospace, or System Default.
- **Language** — English, Tagalog, or Cebuano (Bisaya) (screen labels; this manual stays English).
- **Vibration** — on/off for alert buzzes.
- **Guidance Messages** — on/off for short in-app tips.
- **Reminders** — on/off for daily evening review and low-sun phone banners; works offline.
- **Email Notifications** — on/off for alert-type events (default **ON**).

**Save** applies theme, fonts, and email changes; **Cancel** discards those drafts. **Vibration**, **Guidance Messages**, and **Reminders** change immediately; **Language** applies when you choose it. Live monitoring data always needs an active connection.

<!-- SCREENSHOT: Menu Add Device and Preferences with Save/Cancel callouts -->

---

## 13. Troubleshooting and FAQs

**Dashboard data is frozen or the device shows Offline.**
First look for the offline banner: if your *phone* has no connection, the Dashboard shows your last readings with their time — reconnect and it goes live by itself. If the phone is online but the device reads Offline, the unit has likely lost Wi-Fi or power — confirm the unit is powered and within Wi-Fi range; the status updates within about 10 seconds of the heartbeat returning. Hardware alerts (including *Monitoring Data Stale*) only run while the unit is Online, so an offline unit shows the Offline status and a **Device Offline** notification instead of a stale-data alert.

**My electronics item says Not advisable but I need it.**
That badge means the battery cannot safely cover it right now (low charge, over the safe draw limit, or too costly per hour). Options: recharge via solar, switch to a lighter electronics item, or run it briefly and watch the battery gauge. Do not repeatedly override the warning below 20%.

**I never got the confirmation / recovery / alert email.**
Check spam, verify the address in Menu → Account Profile, and respect the resend throttle (wait ~1 minute). Only *alert*-type events send emails — routine events never do. If Email Notifications is OFF, turn it ON.

**Photo upload fails.**
For custom electronics the picker is library-only (5 MB max). "Over 5 MB" means pick a smaller image or screenshot; "needs photo access" means allow access in device Settings and retry. The mandatory register panel can also use the device camera.

**Why is the app asking me to register what I plugged in?**
The outlet detected a new load above 7 W, so the app opened the required **Electronics Detected (> 7W)** panel. Enter the name, exact watts, and area, then tap **Save & Track Electronics**. **Minimize** only hides the panel for 10 seconds — it returns until the entry is saved. Registering keeps the plugged-in list, safety advice, and reports accurate.

**Export fails or produces nothing.**
Exports need history in the selected range — widen the dates. On phones, the share sheet and the generating step need a few seconds for large ranges (buttons show **Preparing...** then **Generating...**). Use **Open file** in the confirmation panel to reopen the report. On web, check the browser's download bar and popup blocker.

**Login keeps failing.**
Confirm the email verification is done, check caps lock, and note that too many rapid attempts briefly lock sign-in. Use **Forgot Password?** if unsure about the password rather than guessing repeatedly.

**Can't find or connect the AdlaWatt device in Add Device?**
Check Bluetooth is on and permission is allowed. Keep your AdlaWatt device powered on and nearby, then tap **Scan for Devices** or **Scan Again**. If it still does not appear, check the unit's power, then retry.

**Wi-Fi setup or provisioning failed.**
Confirm your **Network Name (SSID)** and **Wi-Fi Password**, Bluetooth is ready, and the device is powered and nearby. Check your Wi-Fi connection, then tap **Retry** or **Send Configuration** again.

**Who do I contact?**
This manual covers app operation. For hardware faults (damaged panel, enclosure, outlet) or account issues you cannot resolve above, contact the AdlaWatt research team at Northern Bukidnon State College — see the **About Us** screen in the app.

---

## 14. Glossary

- **State of charge (SoC)** — battery level as a percentage (0–100%).
- **Depth of discharge (DoD)** — how much of the battery has been used; *Unsafe* means past the healthy limit.
- **Watt-hour (Wh)** — energy unit. Your battery holds 756 Wh total; 151.2 Wh is locked as reserve, leaving 604.8 Wh usable.
- **Reserve floor** — the protected 20% (151.2 Wh) the app never counts as spendable.
- **Load** — the combined wattage your connected electronics draw right now.
- **Solar input / solar status** — incoming panel watts, rated Low / Moderate / High.
- **Time remaining** — estimated runtime at the current load (e.g. `7h 45m`).
- **Plug-in detection** — the outlet notices a new load above 7 W and asks you to register it.
- **ESP32** — the unit's microcontroller that reads sensors and uploads data over Wi-Fi.
- **INA226** — the current/voltage sensor; **INA226 Solar** monitors solar input, **INA226 Load** monitors load.
- **DHT11** — the solar temperature sensor (`DHT11 2 Solar Temp`).
- **DHT22** — the interior temperature sensor (`DHT22 Interior Temp`).
- **DS3231 RTC** — the real-time clock module on the unit.
- **Real-time updates** — the app streams database changes live; no pull-to-refresh needed while online.
- **Normal vs Alert** — notification severities: informational vs needs-attention (alerts also email and vibrate while the unit is online).
- **Activity log** — record of your actions, separate from hardware notifications.

---

## 15. Safety, Limits, and Support

- **Backup only.** AdlaWatt carries you through interruptions; it does not replace grid power. The 600 W appliance ceiling is the limit — never exceed it.
- **Sunlight dependent.** Charging follows the sun; plan heavy use for high-outlook days (see the 5-day outlook).
- **Heat matters.** Treat *High* temperatures as a warning and *Critical* as stop-and-inspect (when safe).
- **Internet required.** Monitoring, notifications, and email all need connectivity on both the phone and the unit.
- **Prototype.** This is a research capstone system, not a commercial product. Report problems to the team so they become thesis data.
- **About the project.** The **About Us** screen in the app describes the team's mission, the developers, and contact details.

---

*End of manual. If a screen in the app disagrees with these steps, the app is newer than this document — follow the app and report the mismatch to the team.*

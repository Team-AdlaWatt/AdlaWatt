import React, {
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";

import Copyright from "@/components/ui/Copyright";
import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import {
  Type,
  useScreenPadding,
} from "@/constants/sizing";
import { DashboardMedium } from "@/constants/dashboardMedium";
import AppLogo from "@/components/ui/AppLogo";
import AppText from "@/components/ui/AppText";
import ManualCallout from "@/components/ManualCallout";
import ManualSectionCard, {
  ManualSubRow,
} from "@/components/ManualSectionCard";
import ManualOpenButton from "@/components/ManualOpenButton";
import { useScrollToTopController } from "@/hooks/useScrollToTopController";
import { useTranslation } from "react-i18next";

import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

// ============================================================
// USER MANUAL
//
// In-app guide mirroring USER-MANUAL.md (the source of truth).
// English content first; Filipino/Cebuano follow under
// dashboard.manual.* keys (i18n-follow-up).
//
// Layout follows the AdlaWatt card language: AnalyticsChartCard
// shells via ManualSectionCard, severity-tinted ManualCallout
// boxes, and a quick-jump chip row using the dashboard
// scroll-to-section pattern.
//
// Figures: every figure's subject is a real dashboard screen, so
// the manual renders a ManualOpenButton (live navigation) instead
// of a screenshot — no bundled screenshots remain, and the screen
// the user opens always matches the installed build.
// ============================================================

const CHIPS: {
  label: string;
  target: string;
}[] = [
  { label: "Quick Start", target: "s2" },
  { label: "Account", target: "s3" },
  { label: "Dashboard", target: "s6" },
  { label: "Electronics", target: "s7" },
  { label: "Reports", target: "s8" },
  { label: "Notifications", target: "s9" },
  { label: "Settings", target: "s12" },
  { label: "Help", target: "s13" },
];

export default function UserManualScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();

  // Responsive gutter: 16/20/24 by phone width (UI-STANDARDS.md).
  const screenPadding = useScreenPadding();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  const scrollRef =
    useRef<ScrollViewInstance | null>(null);

  const scrollToTop =
    useScrollToTopController(scrollRef);

  const sectionTops =
    useRef<Record<string, number>>({});

  const [openRow, setOpenRow] = useState<
    string | null
  >(null);

  const toggleRow = (key: string) => {
    setOpenRow((current) =>
      current === key ? null : key,
    );
  };

  const scrollToSection = (
    key: string,
  ) => {
    const top =
      sectionTops.current[key];

    if (top === undefined) {
      return;
    }

    scrollRef.current?.scrollTo({
      y: Math.max(0, top - 8),
      animated: true,
    });
  };

  // Writes run in onLayout event callbacks (post-layout),
  // never during render — the factory only builds closures.
  const rememberTop =
    (key: string) =>
    (event: {
      nativeEvent: { layout: { y: number } };
    }) => {
      // eslint-disable-next-line react-hooks/refs -- onLayout event write, not a render read
      sectionTops.current[key] =
        event.nativeEvent.layout.y;
    };

  return (
    <ScreenContainer2 scrollToTop={scrollToTop}>
      {/* Fixed Navbar */}
      <NavBar />

      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenPadding },
        ]}
        showsVerticalScrollIndicator={
          false
        }
        onScroll={scrollToTop.reportScroll}
        scrollEventThrottle={16}
      >
        {/* Header */}
        <View style={styles.headerCard}>
          <AppText
            variant="heading"
            style={styles.title}
          >
            {t("dashboard.manual.title")}
          </AppText>

          <AppText
            variant="caption"
            style={styles.subtitle}
          >
            {t("dashboard.manual.subtitle")}
          </AppText>

          {/* Live-navigation hint, stated once for the whole
              screen instead of on every open button (this app
              has no back stack; screens are reached by tab). */}
          <AppText
            variant="caption"
            style={styles.headerHint}
          >
            Green buttons open the live screen.
            Return here via Menu → User Manual.
            Updated December 2026.
          </AppText>
        </View>

        {/* Quick-jump chips */}
        <View style={styles.chipBlock}>
          <AppText
            variant="caption"
            style={styles.chipHeading}
          >
            CONTENTS
          </AppText>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={
              false
            }
            contentContainerStyle={
              styles.chipRow
            }
          >
            {CHIPS.map((chip) => (
              <Pressable
                key={chip.target}
                style={({ pressed }) => [
                  styles.chip,
                  pressed &&
                    styles.chipPressed,
                ]}
                onPress={() =>
                  scrollToSection(
                    chip.target,
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`Go to ${chip.label}`}
              >
                <AppText
                  variant="caption"
                  style={styles.chipText}
                >
                  {chip.label}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* 1 · What Is AdlaWatt? */}
        <View
          onLayout={rememberTop("s1")}
        >
          <ManualSectionCard
            number="1"
            title="What Is AdlaWatt?"
            icon="information-circle"
            subtitle="Purpose, key features, and benefits."
          >
            <AppLogo
              width={180}
              height={100}
            />

            <Para>
              AdlaWatt is a transportable,
              off-grid solar backup power
              system for households. A
              solar panel collects
              sunlight, a battery inside a
              lockable enclosure stores the
              energy, and a built-in AC
              outlet supplies backup
              electricity during power
              interruptions.
            </Para>

            <Bullet>
              Live battery level, voltage,
              stored energy, and time
              remaining
            </Bullet>
            <Bullet>
              Incoming solar power and
              5-day solar outlook
            </Bullet>
            <Bullet>
              Electronics load and
              depth-of-discharge safety
            </Bullet>
            <Bullet>
              Solar panel and interior
              temperatures
            </Bullet>
            <Bullet>
              Smart electronics
              recommendations, alerts,
              and energy reports
            </Bullet>

            <ManualCallout kind="warning">
              AdlaWatt is a backup power
              source only. It is not a
              replacement for the
              electrical grid.
            </ManualCallout>

            <ManualOpenButton
              label="Dashboard"
              route="/dashboard"
              icon="home"
            />
          </ManualSectionCard>
        </View>

        {/* 2 · Quick Start */}
        <View
          onLayout={rememberTop("s2")}
        >
          <ManualSectionCard
            number="2"
            title="Quick Start: Your First 5 Minutes"
            icon="flash"
            subtitle="Your first win, step by step."
          >
            <Step n="1" text="Create your account: username, email, password, agree to the Terms, then Create Account." />
            <Step n="2" text="Confirm your email via the link in your inbox — sign-in stays locked until then." />
            <Step n="3" text="Sign in with your username or email and password." />
            <Step n="4" text="Read your battery gauge: percentage plus Charging, Discharging, or Idle." />
            <Step n="5" text="Check one electronics badge: OK to use means safe, Not advisable means wait for charge." />

            <ManualCallout kind="tip">
              You can also register or sign
              in with Continue with Google
              instead of a password.
            </ManualCallout>
          </ManualSectionCard>
        </View>

        {/* 3 · Creating an Account */}
        <View
          onLayout={rememberTop("s3")}
        >
          <ManualSectionCard
            number="3"
            title="Creating an Account"
            icon="person-add"
            subtitle="Register and confirm your email."
          >
            <Step n="1" text="On the welcome screen, tap Create Account." />
            <Step n="2" text="Username: 3–30 characters, letters, numbers, underscores only. Email: must be valid. Password: 8–72 characters (eye icon previews for 5 seconds)." />
            <Step n="3" text="Agree to the Terms and Conditions, then tap Create Account." />
            <Step n="4" text="A Check your email message stays on screen — open the confirmation email and tap its link." />
            <Step n="5" text="Return to the app and tap Continue to Sign In." />

            <ManualCallout kind="note">
              No email? Check spam, then
              Resend — resends are
              throttled to about one per
              minute. You can also use a
              different email address.
            </ManualCallout>
          </ManualSectionCard>
        </View>

        {/* 4 · Signing In */}
        <View
          onLayout={rememberTop("s4")}
        >
          <ManualSectionCard
            number="4"
            title="Signing In"
            icon="log-in"
            subtitle="Daily entry to your system."
          >
            <Step n="1" text="Enter your username or email and password." />
            <Step n="2" text="Tap Sign In. Unconfirmed emails are bounced back to verification first." />

            <ManualCallout kind="note">
              Wrong password, unconfirmed
              email, or no internet are the
              usual causes. Rapid retries
              briefly lock sign-in — wait a
              moment, or use Forgot
              Password? instead of
              guessing.
            </ManualCallout>
          </ManualSectionCard>
        </View>

        {/* 5 · Resetting Password */}
        <View
          onLayout={rememberTop("s5")}
        >
          <ManualSectionCard
            number="5"
            title="Resetting a Forgotten Password"
            icon="key"
            subtitle="Recover access by email."
          >
            <Step n="1" text="On Sign In, tap Forgot Password?" />
            <Step n="2" text="Enter your account email and tap Send Recovery Link." />
            <Step n="3" text="Tap the link in the email — it opens Reset Password and verifies there." />
            <Step n="4" text="On Email Confirmed, tap Continue to Account or set a new password immediately." />
            <Step n="5" text="Enter the new password twice and tap Update Password." />

            <ManualCallout kind="note">
              Links expire — request a
              fresh one. Recovery emails
              share the one-per-minute
              throttle, and spam folders
              hide them often.
            </ManualCallout>
          </ManualSectionCard>
        </View>

        {/* 6 · Dashboard */}
        <View
          onLayout={rememberTop("s6")}
        >
          <ManualSectionCard
            number="6"
            title="Dashboard: Reading Your System"
            icon="speedometer"
            subtitle="Live monitoring, card by card."
          >
            <Para>
              The Dashboard streams live
              readings whenever the unit
              has internet. If readings
              freeze, jump to
              Troubleshooting.
            </Para>

            <GroupLabel text="Battery" />
            <Bullet>
              Gauge: state of charge in
              percent, animated live.
            </Bullet>
            <Bullet>
              Status: Charging,
              Discharging, or Idle.
            </Bullet>
            <Bullet>
              Voltage, watt-hours, and
              estimated time remaining
              (e.g. 7h 45m).
            </Bullet>
            <Bullet>
              Depth of discharge: Safe or
              Unsafe — Unsafe means
              recharge immediately.
            </Bullet>

            <ManualCallout kind="warning">
              The 20% rule: treat 20%
              battery as empty. A 151.2 Wh
              reserve (20% of 756 Wh) is
              never counted as usable —
              advice, alerts, and DoD all
              follow it.
            </ManualCallout>

            <GroupLabel text="Solar" />
            <Bullet>
              Input watts now, plus Low /
              Moderate / High status.
            </Bullet>
            <Bullet>
              Voltage, current, timer, and
              total harvested energy.
            </Bullet>
            <Bullet>
              Weather card (needs location
              permission, refreshes every
              ~10 min) and the 5-day solar
              outlook naming the best sun
              day.
            </Bullet>

            <GroupLabel text="Load, temperature, device" />
            <Bullet>
              Current load in watts.
            </Bullet>
            <Bullet>
              Solar panel and interior
              temps: Nominal, Elevated,
              High, or Critical.
            </Bullet>
            <Bullet>
              Device Online or Offline.
            </Bullet>

            <ManualCallout kind="warning">
              Critical temperature means
              stop and inspect the unit
              when safe.
            </ManualCallout>

            <Para>
              Use the Electronics tab for
              recommendations and setup.
              The bell icon carries the
              unread badge.
            </Para>
          </ManualSectionCard>
        </View>

        {/* 7 · Electronics */}
        <View
          onLayout={rememberTop("s7")}
        >
          <ManualSectionCard
            number="7"
            title="Electronics: What Can I Safely Use?"
            icon="bulb"
            subtitle="Detection, badges, picks, customs, archives."
          >
            <Bullet>
              OK to use — within your safe
              energy budget.
            </Bullet>
            <Bullet>
              Not advisable — blocked:
              unsafe battery, over the
              draw limit, or too costly
              per hour.
            </Bullet>

            <ManualSubRow
              label="7.1 Plug-in detection and registration"
              expanded={openRow === "s7.1"}
              onToggle={() =>
                toggleRow("s7.1")
              }
            >
              <Para>
                When the outlet detects a stable
                load of at least 1 W (a full
                2-second window, no inverter
                baseline), the Electronics
                Detected (≥ 1 W) panel opens,
                marked Mandatory • Cannot Skip.
                Registration keeps the
                plugged-in list and advice
                accurate.
              </Para>
              <Step n="1" text="On the Detected tab, enter the electronics name. Watts are read from the hardware and are read-only — there is no area to pick or type." />
              <Step n="2" text="Optionally add a photo: Upload Photo (gallery) or Take Photo (camera)." />
              <Step n="3" text="Tap Save & Track Electronics." />
              <ManualCallout kind="note">
                Several plug-ins queue as
                1 of N waiting. Minimize
                (Auto-returns in 20s) hides
                the panel for 20 seconds,
                then it returns. A red N
                Mandatory Entry Pending
                banner with Open Now stays
                until the queue is cleared.
              </ManualCallout>
              <Para>
                If the stable load later rises
                above twice the last registered
                level, the app asks “Did you
                plug another electronics?” —
                Yes opens the mandatory panel,
                No keeps the current load.
                When the outlet reads under 1 W
                for 2 seconds, plugged
                electronics are cleared
                automatically; they stay in
                Recent for one-tap re-adding.
              </Para>
              <Para>
                Three tabs: Detected,
                Recent, Catalog. Recent
                lists electronics you
                already registered; tap to
                re-add — no re-entry. A
                recent can be added only if
                its watts match what&apos;s now
                plugged in (small tolerance;
                a little higher or lower),
                are still inside the
                current load, and the
                remaining battery Wh can
                cover its watts; otherwise
                Save &amp; Track is disabled.
                Re-adding re-selects (no
                duplicate). Capacity still
                applies.
              </Para>
              <Para>
                Catalog tab: choose an
                existing item and its watts
                and area come in read-only.
              </Para>
            </ManualSubRow>

            <ManualSubRow
              label="7.2 Picking from the catalog"
              expanded={openRow === "s7.2"}
              onToggle={() =>
                toggleRow("s7.2")
              }
            >
              <Step n="1" text="Open Electronics and tap Select Electronics." />
              <Step n="2" text="Scroll the catalog, or use the search box." />
              <Step n="3" text="Tap boxes to select (tap again to deselect)." />
              <Step n="4" text="Tap Add — picks come back rated advisable or not." />
              <Para>
                Selection circles mark what
                you plan to run and feed
                the Electronics
                recommendations — plus a
                safety alert if the
                combined load exceeds the
                safe limit at 20% or below.
              </Para>
            </ManualSubRow>

            <ManualSubRow
              label="7.3 Adding a custom electronics item"
              expanded={openRow === "s7.3"}
              onToggle={() =>
                toggleRow("s7.3")
              }
            >
              <Step n="1" text="In the selection modal, tap Add Custom." />
              <Step n="2" text="Enter the name and one exact wattage (1–600 W) — no min/max." />
              <Step n="3" text="Photo (optional): tap the photo area, Choose from Library, pick an image (5 MB max). Attaches on save; otherwise the default icon is used." />
              <Step n="4" text="Tap Add — it registers, ready for recommendation." />
              <ManualCallout kind="tip">
                Look wattage up online
                (nameplate or maker specs)
                — accurate numbers make
                accurate advice.
              </ManualCallout>
            </ManualSubRow>

            <ManualSubRow
              label="7.4 3-dot menu: edit, archive, delete"
              expanded={openRow === "s7.4"}
              onToggle={() =>
                toggleRow("s7.4")
              }
            >
              <Bullet>
                Pen icon — edit in a modal.
              </Bullet>
              <Bullet>
                Box icon — archive after a
                Yes/No confirm.
              </Bullet>
              <Bullet>
                Trash icon — delete after a
                Yes/No confirm, permanently.
              </Bullet>
              <ManualCallout kind="note">
                The menu sits bottom-right
                of the box and closes by
                itself after ~3 seconds —
                or tap the dots again.
              </ManualCallout>
            </ManualSubRow>

            <ManualSubRow
              label="7.5 Archives"
              expanded={openRow === "s7.5"}
              onToggle={() =>
                toggleRow("s7.5")
              }
            >
              <Step n="1" text="Tap Archived below the search box (count shown)." />
              <Step n="2" text="Edit, unarchive, or delete archived items." />
              <Step n="3" text="Unarchiving returns the item to the custom display; Back in the footer returns to selection." />
            </ManualSubRow>

            <ManualSubRow
              label="7.6 Select all and reset"
              expanded={openRow === "s7.6"}
              onToggle={() =>
                toggleRow("s7.6")
              }
            >
              <Para>
                Footer bulk actions: Select
                All picks everything;
                Reset clears all
                selections.
              </Para>
            </ManualSubRow>

            <ManualSubRow
              label="7.7 Sorting the list"
              expanded={openRow === "s7.7"}
              onToggle={() =>
                toggleRow("s7.7")
              }
            >
              <Para>
                Advisability segments filter
                the list; sorting is by power
                level.
              </Para>
            </ManualSubRow>

            <ManualOpenButton
              label="Electronics"
              route="/dashboard/electronics"
              icon="grid"
            />
          </ManualSectionCard>
        </View>

        {/* 8 · Analytics & Reports */}
        <View
          onLayout={rememberTop("s8")}
        >
          <ManualSectionCard
            number="8"
            title="Analytics & Reports"
            icon="bar-chart"
            subtitle="History, trends, and exports."
          >
            <Para>
              Each chart card has its own
              Daily, Weekly, Monthly, or
              Yearly toggle. Ranges end at
              the newest reading: Daily =
              last 24 hours, Weekly = last 7
              days, Monthly = last month,
              Yearly = last year. Changing
              one card does not change the
              others.
            </Para>
            <Para>
              Swipe a chart sideways to
              scroll; the wattage axis stays
              pinned left and the newest
              reading is on the right.
            </Para>

            <Step n="1" text="Open Analytics and go to the Generate Overall Report card." />
            <Step n="2" text="Choose Daily, Weekly, Monthly, or Yearly, or set From and To yourself." />
            <Step n="3" text="The buttons fill From and To for you; manual dates stay put until you change them." />
            <Step n="4" text="Tap Export CSV (spreadsheet data) or Export PDF (formatted report)." />
            <Step n="5" text="On phones the system share sheet opens to send or save the file, then a panel shows the filename, Device storage, and Open file. On web the file downloads." />
            <Step n="6" text="Buttons show Preparing... then Generating CSV or PDF and stay locked until done — no double taps." />

            <ManualCallout kind="note">
              Long periods make large PDFs:
              the table shows the head of
              the range; the CSV always
              holds the complete dataset.
            </ManualCallout>

            <ManualOpenButton
              label="Analytics"
              route="/dashboard/analytics"
              icon="bar-chart"
            />
            <ManualOpenButton
              label="Generate Overall Report"
              route={{
                pathname: "/dashboard/analytics",
                params: { focus: "report" },
              }}
              icon="document-text"
            />
          </ManualSectionCard>
        </View>

        {/* 9 · Notifications */}
        <View
          onLayout={rememberTop("s9")}
        >
          <ManualSectionCard
            number="9"
            title="Notifications"
            icon="notifications"
            subtitle="What the hardware did."
          >
            <Bullet>
              Normal — routine: charging
              started, fully charged,
              solar changed, device
              online, device offline.
            </Bullet>
            <Bullet>
              Alert — needs attention:
              low battery (≤20%), unsafe
              DoD, critical heat, stale or
              missing data while online,
              unsafe load on low battery.
            </Bullet>

            <ManualCallout kind="warning">
              Hardware alerts run only while
              the unit is Online. When it goes
              offline they pause — the Device
              Offline notification and
              Dashboard Offline status are the
              signal to check the unit.
            </ManualCallout>

            <ManualCallout kind="note">
              Email Notifications (Menu →
              Preferences, default ON)
              emails alert-type events
              only — in-app rows are always
              kept, and hardware alerts
              email only while the unit is
              Online. Reminders (default ON)
              are on-device banners — a
              daily evening review and a
              low-sun morning advisory —
              that work fully offline.
              Vibration (default ON)
              buzzes gently while unread
              alerts exist.
            </ManualCallout>

            <Para>
              Filter by type (All /
              Normal / Alert) and time.
              Tap to mark read, or Mark
              all as read. The bell badge
              counts unread; pages turn
              with Prev / Next.
            </Para>

            <ManualOpenButton
              label="Notifications"
              route="/dashboard/notifications"
              icon="notifications"
            />
          </ManualSectionCard>
        </View>

        {/* 10 · Activity Logs */}
        <View
          onLayout={rememberTop("s10")}
        >
          <ManualSectionCard
            number="10"
            title="Activity Logs"
            icon="list"
            subtitle="What you did — not the hardware."
          >
            <Para>
              Sign-ins, electronics changes,
              and settings updates live
              here, typed Info, Warning,
              Error, Critical. Hardware
              events stay in Notifications
              by design. Filter by type and
              time, page with Prev / Next;
              the Dashboard preview links
              here via View All.
            </Para>

            <ManualOpenButton
              label="Activity Logs"
              route="/dashboard/activity-logs"
              icon="list"
            />
          </ManualSectionCard>
        </View>

        {/* 11 · Components */}
        <View
          onLayout={rememberTop("s11")}
        >
          <ManualSectionCard
            number="11"
            title="Components: System Health"
            icon="hardware-chip"
            subtitle="Is the unit itself healthy?"
          >
            <Para>
              The eight installed parts —
              ESP32-S3, INA226 Solar, INA226
              Load, DS18B20, DHT11, Relay
              Module 5V 1 Channel, SPI TFT
              Display, and 5V DC Fan — show
              live Active / Inactive with
              photos.
            </Para>
            <Para>
              If the ESP32 is offline, all
              parts show Inactive. If the
              Dashboard reads Offline while
              your phone is online, that
              points to the unit side (power,
              wiring, or its Wi-Fi) — not
              the app.
            </Para>

            <GroupLabel text="SPI TFT Display" />
            <Bullet>
              Shows minimal live data from
              real-time monitoring on the
              Dashboard.
            </Bullet>
            <Bullet>
              Includes a QR code screen for
              downloading the app.
            </Bullet>
            <Bullet>
              Includes a Wi-Fi connection
              screen for connecting to
              Wi-Fi.
            </Bullet>

            <ManualOpenButton
              label="Components"
              route="/dashboard/components"
              icon="hardware-chip"
            />
          </ManualSectionCard>
        </View>

        {/* 12 · Menu, Add Device, Preferences */}
        <View
          onLayout={rememberTop("s12")}
        >
          <ManualSectionCard
            number="12"
            title="Menu: Account, Add Device, and Preferences"
            icon="settings"
            subtitle="Your profile, device setup, and app preferences."
          >
            <GroupLabel text="Account Profile" />
            <Bullet>
              Username and email edits need
              your current password to
              confirm; a new email must be
              confirmed via its link.
            </Bullet>
            <Bullet>
              Password change: current
              plus new twice. Log Out asks
              first — always use it on
              shared phones.
            </Bullet>

            <GroupLabel text="Add Device" />
            <Para>
              Menu → Add Device connects
              and sets up your AdlaWatt
              monitoring device.
            </Para>
            <Step n="1" text="Turn on Bluetooth and allow permission; keep your AdlaWatt device powered on and nearby." />
            <Step n="2" text="Tap Scan for Devices, then select your AdlaWatt device. Tap Scan Again if it is not listed." />
            <Step n="3" text="Under Wi-Fi Configuration, enter Network Name (SSID) and Wi-Fi Password." />
            <Step n="4" text="Under Account, confirm Monitoring assignment verified." />
            <Step n="5" text="Tap Send Configuration and wait for Configuration saved successfully." />
            <ManualCallout kind="note">
              If setup fails, check your
              Wi-Fi details and Bluetooth,
              then tap Retry or Send
              Configuration again. See
              Troubleshooting below.
            </ManualCallout>

            <GroupLabel text="Preferences" />
            <Bullet>
              Menu → Preferences opens a
              separate Preferences screen.
              Theme System / Light / Dark;
              Font Size Small / Medium /
              Big; Font Family Inter,
              Times New Roman, Roboto,
              Monospace, or System Default.
            </Bullet>
            <Bullet>
              Language English / Tagalog /
              Cebuano (Bisaya); Vibration;
              Guidance Messages; Reminders;
              and Email Notifications
              (alert-type events; default
              ON).
            </Bullet>

            <ManualCallout kind="note">
              Save applies theme, fonts,
              and email changes; Cancel
              discards those drafts.
              Vibration, Guidance Messages,
              and Reminders change
              immediately; language applies
              when chosen.
            </ManualCallout>

            <ManualOpenButton
              label="Menu"
              route="/dashboard/menu"
              icon="settings"
            />
            <ManualOpenButton
              label="Add Device"
              route="/dashboard/add-device"
              icon="bluetooth"
            />
            <ManualOpenButton
              label="Preferences"
              route="/dashboard/preferences"
              icon="settings"
            />
          </ManualSectionCard>
        </View>

        {/* 13 · Troubleshooting */}
        <View
          onLayout={rememberTop("s13")}
        >
          <ManualSectionCard
            number="13"
            title="Troubleshooting and FAQs"
            icon="help-circle"
            subtitle="Fix it yourself first."
          >
            <Faq
              id="q1"
              q="Dashboard frozen or device Offline?"
              a="Check phone internet first. If the phone is online, the unit lost Wi-Fi or power — confirm it is powered and in range, then wait for the heartbeat. Hardware alerts, including Monitoring Data Stale, run only while the unit is Online; an offline unit shows Offline and a Device Offline notification instead."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q2"
              q="An electronics item says Not advisable but I need it?"
              a="The battery cannot safely cover it now. Recharge via solar, pick a lighter electronics item, or run it briefly while watching the gauge. Do not repeatedly override below 20%."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q3"
              q="No confirmation, recovery, or alert email?"
              a="Check spam, verify the address in Account Profile, respect the one-per-minute resend throttle. Only alert-type events email — routine ones never do — and Email Notifications must be ON."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q4"
              q="Photo upload fails?"
              a="Library-only for custom items, 5 MB max. Over-limit: pick a smaller image. Permission error: allow photo access in device Settings and retry. The mandatory register panel can also use the camera."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q5"
              q="Export fails or produces nothing?"
              a="Widen the date range — empty ranges export nothing. On phones, the share sheet and generating step take a few seconds for large ranges; use Open file in the confirmation panel. On web, check downloads and the popup blocker."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q8"
              q="Why must I register what I plugged in?"
              a="The outlet saw a stable load of at least 1 W. Enter a name, add an optional photo, then Save & Track Electronics — watts come from the hardware and are read-only. Minimize hides the panel for only 20 seconds; it returns until the entry is saved."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q6"
              q="Login keeps failing?"
              a="Finish email verification, check caps lock, and pause after rapid attempts (brief lockout). Use Forgot Password? instead of guessing."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q9"
              q="Can't find or connect the AdlaWatt device in Add Device?"
              a="Check Bluetooth is on and permission is allowed, keep the AdlaWatt device powered on and nearby, then tap Scan for Devices or Scan Again. If it still does not appear, check the unit's power, then retry."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q10"
              q="Wi-Fi setup or provisioning failed?"
              a="Confirm the Network Name (SSID) and Wi-Fi Password, Bluetooth is ready, the device is powered and nearby, and Monitoring assignment verified. Check your Wi-Fi connection, then tap Retry or Send Configuration again."
              openRow={openRow}
              onToggle={toggleRow}
            />
            <Faq
              id="q7"
              q="Who do I contact?"
              a="App issues you cannot fix here, plus any hardware fault: the AdlaWatt team at Northern Bukidnon State College — see About Us in the app."
              openRow={openRow}
              onToggle={toggleRow}
            />
          </ManualSectionCard>
        </View>

        {/* 14 · Glossary */}
        <View
          onLayout={rememberTop("s14")}
        >
          <ManualSectionCard
            number="14"
            title="Glossary"
            icon="book"
            subtitle="Terms the app actually uses."
          >
            <Term
              term="State of charge (SoC)"
              def="Battery level, 0–100%."
            />
            <Term
              term="Depth of discharge (DoD)"
              def="How much is used up; Unsafe means past the healthy limit."
            />
            <Term
              term="Watt-hour (Wh)"
              def="Energy unit. 756 Wh total, 151.2 Wh locked reserve, 604.8 Wh usable."
            />
            <Term
              term="Reserve floor"
              def="Protected 20% the app never counts as spendable."
            />
            <Term
              term="Load"
              def="Combined wattage drawn right now."
            />
            <Term
              term="Solar input / status"
              def="Incoming panel watts, rated Low / Moderate / High."
            />
            <Term
              term="Time remaining"
              def="Estimated runtime at current load (e.g. 7h 45m)."
            />
            <Term
              term="Plug-in detection"
              def="The outlet notices a stable load of at least 1 W and asks you to register it."
            />
            <Term
              term="ESP32"
              def="Unit microcontroller reading sensors over Wi-Fi."
            />
            <Term
              term="INA226"
              def="Current/voltage sensor — one for solar input, one for load."
            />
            <Term
              term="DS18B20"
              def="Solar-panel temperature sensor."
            />
            <Term
              term="DHT11"
              def="Interior temperature sensor."
            />
            <Term
              term="Real-time updates"
              def="Live database streaming; no refresh needed while online."
            />
            <Term
              term="Normal vs Alert"
              def="Informational vs needs-attention (alerts email + vibrate while online)."
            />
            <Term
              term="Activity log"
              def="Your actions — separate from hardware notifications."
            />
          </ManualSectionCard>
        </View>

        {/* 15 · Safety */}
        <View
          onLayout={rememberTop("s15")}
        >
          <ManualSectionCard
            number="15"
            title="Safety, Limits, and Support"
            icon="shield-checkmark"
            subtitle="Rules that protect the system."
          >
            <Bullet>
              Backup only — never exceed
              the 600 W electronics ceiling.
            </Bullet>
            <Bullet>
              Sunlight dependent — plan
              heavy use for high-outlook
              days.
            </Bullet>
            <Bullet>
              High heat warns; Critical
              heat means stop and inspect
              when safe.
            </Bullet>
            <Bullet>
              Internet required on both
              phone and unit.
            </Bullet>

            <ManualCallout kind="note">
              Research prototype, not a
              commercial product — report
              problems to the team so they
              become thesis data. The
              About Us screen lists
              the developers and
              contact details.
            </ManualCallout>
          </ManualSectionCard>
        </View>

        <Copyright />
      </ScrollView>
    </ScreenContainer2>
  );
}

// ============================================================
// SMALL PIECES (screen-local, mirror the md conventions:
// tappable labels bold, literal values code-style)
// ============================================================

function Para({
  children,
}: {
  children: React.ReactNode;
}) {
  const colors = useAppColors();

  return (
    <AppText
      variant="body"
      style={{
        color: colors.text,
        fontSize: Type.caption,
        lineHeight: 21,
        marginTop: 8,
      }}
    >
      {children}
    </AppText>
  );
}

function GroupLabel({
  text,
}: {
  text: string;
}) {
  const colors = useAppColors();

  return (
    <AppText
      variant="body"
      style={{
        color: colors.text,
        fontWeight: "700",
        fontSize: Type.caption,
        marginTop: 12,
      }}
    >
      {text}
    </AppText>
  );
}

function Bullet({
  children,
}: {
  children: React.ReactNode;
}) {
  const colors = useAppColors();

  return (
    <View
      style={{
        flexDirection: "row",
        marginTop: 6,
        paddingRight: 4,
      }}
    >
      <AppText
        variant="body"
        style={{
          color: colors.textSecondary,
          fontSize: Type.caption,
          marginRight: 6,
        }}
      >
        •
      </AppText>

      <AppText
        variant="body"
        style={{
          color: colors.text,
          fontSize: Type.caption,
          lineHeight: 21,
          flex: 1,
        }}
      >
        {children}
      </AppText>
    </View>
  );
}

function Step({
  n,
  text,
}: {
  n: string;
  text: string;
}) {
  const colors = useAppColors();

  return (
    <View
      style={{
        flexDirection: "row",
        marginTop: 6,
        paddingRight: 4,
      }}
    >
      <AppText
        variant="body"
        style={{
          color: colors.primaryText,
          fontWeight: "700",
          fontSize: Type.caption,
          marginRight: 6,
        }}
      >
        {n}.
      </AppText>

      <AppText
        variant="body"
        style={{
          color: colors.text,
          fontSize: Type.caption,
          lineHeight: 21,
          flex: 1,
        }}
      >
        {text}
      </AppText>
    </View>
  );
}

function Term({
  term,
  def,
}: {
  term: string;
  def: string;
}) {
  const colors = useAppColors();

  return (
    <View style={{ marginTop: 8 }}>
      <AppText
        variant="body"
        style={{
          color: colors.text,
          fontWeight: "700",
          fontSize: Type.caption,
        }}
      >
        {term}
      </AppText>

      <AppText
        variant="body"
        style={{
          color: colors.textSecondary,
          fontSize: Type.caption,
          lineHeight: 21,
          marginTop: 1,
        }}
      >
        {def}
      </AppText>
    </View>
  );
}

function Faq({
  id,
  q,
  a,
  openRow,
  onToggle,
}: {
  id: string;
  q: string;
  a: string;
  openRow: string | null;
  onToggle: (key: string) => void;
}) {
  return (
    <ManualSubRow
      label={q}
      expanded={openRow === id}
      onToggle={() => onToggle(id)}
    >
      <AppText
        variant="body"
        style={{ fontSize: Type.caption, lineHeight: 21 }}
      >
        {a}
      </AppText>
    </ManualSubRow>
  );
}

const manualDimensions = {
  borderWidth:
    DashboardMedium.dashboard.borderWidth,
  cardRadius:
    DashboardMedium.dashboard.cardRadius,
  padding: DashboardMedium.dashboard.cardPadding,
  marginBottom:
    DashboardMedium.dashboard.sectionSpacing,
};

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      paddingTop: 20,
      paddingBottom: 24,
    },

    /* Header (preserved from template) */

    headerCard: {
      backgroundColor: colors.glass.white,

      borderWidth:
        manualDimensions.borderWidth,

      borderColor: colors.cardBorder,

      borderRadius:
        manualDimensions.cardRadius,

      padding: manualDimensions.padding,

      marginBottom: 14,
    },

    title: {
      color: colors.text,
      fontWeight: "700",
      fontSize: Type.body,
    },

    subtitle: {
      color: colors.textSecondary,

      marginTop: 6,

      fontWeight: "400",
      fontSize: Type.caption,

      lineHeight: 19,
    },

    headerHint: {
      color: colors.textSecondary,

      marginTop: 8,

      fontWeight: "600",
      fontSize: Type.caption,

      lineHeight: 19,
    },

    /* Contents chips */

    chipBlock: {
      width: "100%",
      marginBottom: 10,
    },

    chipHeading: {
      color: colors.textSecondary,
      fontWeight: "700",
      fontSize: Type.caption,
      paddingHorizontal: 4,
      marginBottom: 6,
    },

    chipRow: {
      gap: 8,
      paddingRight: 4,
    },

    chip: {
      backgroundColor: colors.surface,
      borderWidth: manualDimensions.borderWidth,
      borderColor: colors.border,
      borderRadius: 999,
      minHeight: DashboardMedium.touch.target,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: "center",
    },

    chipPressed: {
      opacity: 0.6,
    },

    chipText: {
      color: colors.primaryText,
      fontWeight: "600",
    },
  });

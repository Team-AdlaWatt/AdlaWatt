import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  BackHandler,
  Modal,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppText from "@/components/ui/AppText";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";
import { Bar, Card, Touch, Type } from "@/constants/sizing";
import { Radius } from "@/constants/theme";
import { Routes } from "@/constants/routes";
import { performSignOut } from "@/services/signOut";

// ============================================================
// ADMIN NAV BAR TOP (English-only, pinned light)
//
// Geometry-exact match to the household `Navbar`
// (src/components/layout/Navbar.tsx). Only differences:
//   - NO notification bell
//   - NO avatar / profile picture
//   - plain "Admin" text beside the hamburger (no username)
// Hamburger opens an account menu: Log Out / Exit.
// `logoSize` + `LOGO_ASPECT` + `navBarDimensions` are copied
// verbatim from Navbar.tsx so the logo is identical; the user
// navbar is canonical and is NOT modified.
// ============================================================

export default function AdminNavBarTop() {
  const colors = useAppColors();

  const { width: screenWidth } = useWindowDimensions();

  const insets = useSafeAreaInsets();

  const [menuVisible, setMenuVisible] = useState(false);

  const styles = useMemo(
    () => getStyles(colors, screenWidth),
    [colors, screenWidth],
  );

  // `Admin` hidden below 380dp exactly like the username in
  // Navbar (screenWidth >= 380 -> show).
  const showAdminText = screenWidth >= 380;

  const closeMenu = () => setMenuVisible(false);

  const handleLogout = () => {
    closeMenu();

    const logout = () => {
      performSignOut();
      router.replace(Routes.LOGIN);
    };

    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        "Are you sure you want to sign out?",
      );

      if (confirmed) {
        logout();
      }

      return;
    }

    Alert.alert(
      "Log Out",
      "Are you sure you want to sign out?",
      [
        { text: "No", style: "cancel" },
        {
          text: "Yes",
          style: "destructive",
          onPress: logout,
        },
      ],
    );
  };

  const handleExit = () => {
    closeMenu();

    const exitApp = () => {
      if (Platform.OS === "android") {
        BackHandler.exitApp();
        return;
      }

      if (Platform.OS === "web") {
        router.replace(Routes.DASHBOARD);
      }
    };

    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        "Are you sure you want to exit AdlaWatt?",
      );

      if (confirmed) {
        exitApp();
      }

      return;
    }

    Alert.alert(
      "Exit App",
      "AdlaWatt will close. Are you sure?",
      [
        { text: "No", style: "cancel" },
        {
          text: "Yes",
          style: "destructive",
          onPress: exitApp,
        },
      ],
    );
  };

  return (
    <>
      <View
        style={[
          styles.wrapper,
          {
            width: screenWidth,
            alignSelf: "center",
            paddingTop: insets.top,
          },
        ]}
      >
        <View style={styles.container}>
          {/* LOGO (same trimmed asset + size as user Navbar) */}
          <View style={styles.leftCluster}>
            <Image
              source={require("@/assets/images/adlawatt-logo-header.trimmed.png")}
              style={styles.logo}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          </View>

          {/* RIGHT CLUSTER: "Admin" + hamburger. No bell, no avatar. */}
          <View style={styles.actions}>
            {showAdminText ? (
              <AppText
                variant="caption"
                style={styles.adminText}
                numberOfLines={1}
                accessibilityRole="header"
              >
                Admin
              </AppText>
            ) : null}

            <Pressable
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Account menu"
              style={({ pressed }) => [
                styles.menuButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="menu-outline"
                size={Touch.icon}
                color={colors.bar.text}
              />
            </Pressable>
          </View>
        </View>

        {/* SECONDARY ACCENT LINE */}
        <View style={styles.accentLine} />
      </View>

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={closeMenu}
      >
        <Pressable
          style={[
            styles.overlay,
            { paddingTop: insets.top + Bar.appBar + 4 },
          ]}
          onPress={closeMenu}
        >
          <View style={styles.menuCard}>
            <AppText variant="body" style={styles.menuTitle}>
              Account
            </AppText>

            <Pressable
              onPress={handleLogout}
              accessibilityRole="button"
              accessibilityLabel="Log out"
              style={({ pressed }) => [
                styles.menuRow,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="log-out-outline"
                size={22}
                color={colors.error}
              />

              <AppText variant="body" style={styles.logoutText}>
                Log Out
              </AppText>
            </Pressable>

            {Platform.OS !== "ios" ? (
              <Pressable
                onPress={handleExit}
                accessibilityRole="button"
                accessibilityLabel="Exit app"
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="exit-outline"
                  size={22}
                  color={colors.text}
                />

                <AppText variant="body" style={styles.exitText}>
                  Exit
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

// ---- Verbatim copy from src/components/layout/Navbar.tsx ----
const LOGO_ASPECT = 936 / 472;

const navBarDimensions = {
  accentHeight: 3,
  logoHorizontalGap: 8,
  logoVerticalPad: 4,
  logoZoomOut: 5,
  logoReservedRight: 48 + 8,
};

function logoSize(screenWidth: number): {
  width: number;
  height: number;
} {
  const appBar = Bar.appBar;

  let height =
    appBar -
    navBarDimensions.accentHeight -
    2 * navBarDimensions.logoVerticalPad -
    navBarDimensions.logoZoomOut;

  let width = height * LOGO_ASPECT;

  const maxWidth = Math.max(
    1,
    screenWidth -
      2 * Card.padding -
      navBarDimensions.logoReservedRight -
      navBarDimensions.logoHorizontalGap,
  );

  if (width > maxWidth) {
    width = maxWidth;
    height = Math.min(height, width / LOGO_ASPECT);
  }

  return { width, height };
}

const getStyles = (
  colors: AppColors,
  screenWidth: number,
) =>
  StyleSheet.create({
    wrapper: {
      width: "100%",
      zIndex: 100,
      elevation: 8,
      boxShadow: "0px 2px 4px rgba(0,0,0,0.12)",
    },

    container: {
      height: Bar.appBar,
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: Card.padding,
      backgroundColor: colors.bar.background,
    },

    leftCluster: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
      minWidth: 0,
    },

    logo: logoSize(screenWidth),

    actions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
      minWidth: 0,
    },

    adminText: {
      color: colors.bar.text,
      fontSize: Type.caption,
      fontWeight: "600",
      maxWidth: 100,
      flexShrink: 1,
    },

    menuButton: {
      width: Touch.target,
      height: Touch.target,
      alignItems: "center",
      justifyContent: "center",
    },

    accentLine: {
      width: "100%",
      height: navBarDimensions.accentHeight,
      backgroundColor: colors.bar.accent,
    },

    pressed: { opacity: 0.7 },

    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.4)",
      justifyContent: "flex-start",
      alignItems: "flex-end",
      paddingRight: 16,
    },

    menuCard: {
      width: 220,
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 2,
      borderColor: colors.dashboard.cardBorder,
      paddingVertical: 8,
      boxShadow: "0px 4px 12px rgba(0,0,0,0.18)",
    },

    menuTitle: {
      color: colors.textSecondary,
      fontWeight: "700",
      paddingHorizontal: 16,
      paddingVertical: 8,
    },

    menuRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: Touch.target,
      paddingHorizontal: 16,
    },

    logoutText: { color: colors.error, fontWeight: "700" },

    exitText: { color: colors.text, fontWeight: "700" },
  });

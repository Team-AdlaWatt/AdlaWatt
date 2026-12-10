import { Colors } from "@/constants/colors";
import { useAppFonts } from "@/hooks/useAppFonts";
import { useAuth } from "@/context/AuthContext";
import {
  getCurrentUserProfile,
  resolveOnboardingAwareRoute,
} from "@/services/auth";
import { Routes } from "@/constants/routes";
import AppText from "@/components/ui/AppText";
import { router } from "expo-router";
import { useCallback } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

export default function SplashScreen() {
  const fontsLoaded = useAppFonts();
  const { isLoaded: authLoaded, isSignedIn } =
    useAuth();

  const ready = fontsLoaded && authLoaded;

  const continueToApp = useCallback(async () => {
    if (!ready) return;

    // Cold-start restore diagnosis: records whether
    // a persisted session survived.
    console.info(
      `[auth] cold-start restore: ${
        isSignedIn ? "signed-in" : "no-session"
      }`,
    );

    if (!isSignedIn) {
      router.replace(Routes.LOGIN);
      return;
    }

    // Cold start routing: admin test account lands on
    // /admin, first-time household users on /onboarding,
    // everyone else on /dashboard.
    try {
      const profile = await getCurrentUserProfile();

      router.replace(
        resolveOnboardingAwareRoute(
          profile.success
            ? (profile as { role?: unknown }).role
            : null,
          profile.success
            ? profile.onboardingCompleted
            : true,
        ) as never,
      );
    } catch {
      router.replace(Routes.DASHBOARD);
    }
  }, [isSignedIn, ready]);

  return (
    <View style={styles.container}>
      <Image
        source={require("../../../assets/images/adlawatt-logo.png")}
        style={styles.logo}
        resizeMode="contain"
      />

      <Pressable
        style={[
          styles.loadingButton,
          !ready && styles.loadingButtonDisabled,
        ]}
        onPress={() => {
          void continueToApp();
        }}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityLabel={ready ? "Continue" : "Loading"}
        accessibilityState={{
          busy: !ready,
          disabled: !ready,
        }}
      >
        {!ready ? (
          <ActivityIndicator
            size="small"
            color={Colors.light.primary}
          />
        ) : null}

        <AppText style={styles.loadingButtonText}>
          {ready ? "Continue" : "Loading"}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  logo: {
    width: 300,
    height: 200,
    marginBottom: 5,
  },
  loadingButton: {
    minHeight: 48,
    minWidth: 144,
    marginTop: 40,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
  },
  loadingButtonDisabled: {
    opacity: 0.7,
  },
  loadingButtonText: {
    color: Colors.light.onPrimary,
    fontWeight: "700",
  },
});

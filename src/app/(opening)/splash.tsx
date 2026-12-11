import { useAppFonts } from "@/hooks/useAppFonts";
import { useAuth } from "@/context/AuthContext";
import {
  getCurrentUserProfile,
  resolveOnboardingAwareRoute,
} from "@/services/auth";
import { Routes } from "@/constants/routes";
import NeutralShell from "@/components/ui/NeutralShell";
import { TWO_SECONDS_MS } from "@/services/refreshCoordinator";
import { router } from "expo-router";
import { useCallback, useEffect } from "react";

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

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;

    const timer = setTimeout(() => {
      if (!cancelled) {
        void continueToApp();
      }
    }, TWO_SECONDS_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [continueToApp, ready]);

  return <NeutralShell />;
}

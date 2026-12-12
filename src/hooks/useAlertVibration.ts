import { useEffect } from "react";

import { useAuth } from "@/context/AuthContext";
import {
  subscribeResilientChannel,
  type ResilientSubscription,
} from "@/services/realtimeResubscribe";
import {
  stopAlertVibration,
  syncAlertVibration,
} from "@/services/alertVibration";

// ============================================================
// USE ALERT VIBRATION
// ============================================================
//
// Mount once per signed-in dashboard (dashboard layout).
// Buzz starts when an unread alert exists — checked on
// mount (covers foreground restores) and reconciled on
// every Normal/Alert insert, update, delete, read change,
// and realtime reconnect. Silence comes from mark-as-read
// (direct stop call on that screen), zero unread rows, no
// unread Alert (Normal alone is insufficient), the
// preference turning OFF, sign-out, or unmount. Failures
// stay silent: vibration is ambience, never an error surface.
// ============================================================

export function useAlertVibration(): void {
  const { isSignedIn, user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    let mounted = true;
    let subscription: ResilientSubscription | null =
      null;

    if (!isSignedIn || !userId) {
      stopAlertVibration();
      return;
    }

    // Covers foreground restores: buzz if unread alerts are
    // already waiting (e.g. arrived while signed out of the
    // dashboard scope or before this mount). The trailing
    // guard kills a late resolve that lands after unmount so
    // no orphaned buzz survives teardown.
    void syncAlertVibration().then(() => {
      if (!mounted) {
        stopAlertVibration();
      }
    });

    subscription = subscribeResilientChannel({
      topic: `vibration-alerts-${userId}`,
      label: "Vibration alerts",
      build: (base) =>
        base.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (!mounted) {
              return;
            }

            const incoming = (
              payload as {
                eventType?: unknown;
                new?: {
                  type?: unknown;
                  read?: unknown;
                } | null;
              }
            );

            const isNewUnreadAlert =
              incoming.eventType === "INSERT" &&
              incoming.new?.type === "alert" &&
              incoming.new?.read === false;

            // Reconcile inserts, read/type changes, deletes,
            // and Normal + Alert traffic against the actual
            // current inbox. Only an unread Alert can start
            // vibration; Normal can never start it.
            void syncAlertVibration(
              isNewUnreadAlert
                ? "insert"
                : "sync",
            );
          },
        ),
      isAlive: () => mounted,
      onChannel: () => {},
      onSubscribed: () => {
        if (mounted) {
          void syncAlertVibration();
        }
      },
    });

    return () => {
      mounted = false;

      if (subscription) {
        subscription.stop();
        subscription = null;
      }

      stopAlertVibration();
    };
    // userId is a primitive and safe to depend on.
  }, [isSignedIn, userId]);
}

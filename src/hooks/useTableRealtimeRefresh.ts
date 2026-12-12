import { useEffect, useRef } from "react";

import { getAuthenticatedUserSafe } from "@/lib/supabase";
import {
  subscribeResilientChannel,
  type ResilientSubscription,
} from "@/services/realtimeResubscribe";

type RealtimeEvent =
  | "INSERT"
  | "UPDATE"
  | "DELETE"
  | "*";

interface UseTableRealtimeRefreshOptions {
  table: string;
  topic: string;
  onRefresh: () => void | Promise<void>;
  enabled?: boolean;
  event?: RealtimeEvent;
  debounceMs?: number;
}

export function useTableRealtimeRefresh({
  table,
  topic,
  onRefresh,
  enabled = true,
  event = "*",
  debounceMs = 250,
}: UseTableRealtimeRefreshOptions): void {
  const mounted = useRef(true);
  const refreshRef = useRef(onRefresh);
  const timer = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let stopped = false;
    let running = false;
    let pending = false;
    let subscription: ResilientSubscription | null = null;

    const schedule: () => void = () => {
      if (!mounted.current || stopped) {
        return;
      }

      // Never discard a change that lands during an in-flight
      // query. `flush` will schedule one trailing reconciliation
      // after the current snapshot has settled.
      if (running) {
        pending = true;
        return;
      }

      if (timer.current) {
        clearTimeout(timer.current);
      }

      timer.current = setTimeout(() => {
        timer.current = null;
        void flush();
      }, debounceMs);
    };

    const flush = async (): Promise<void> => {
      if (!mounted.current || stopped) {
        return;
      }

      if (running) {
        pending = true;
        return;
      }

      running = true;
      pending = false;

      try {
        await refreshRef.current();
      } catch (error) {
        console.error(
          `Realtime refresh failed for ${table}:`,
          error instanceof Error
            ? error.message
            : error,
        );
      } finally {
        running = false;

        if (
          mounted.current &&
          !stopped &&
          pending
        ) {
          pending = false;
          schedule();
        }
      }
    };

    void getAuthenticatedUserSafe()
      .then((user) => {
        if (!user || stopped || !mounted.current) {
          return;
        }

        subscription = subscribeResilientChannel({
          topic: `${topic}-${user.id}`,
          label: topic,
          build: (base) =>
            base.on(
              "postgres_changes",
              {
                event,
                schema: "public",
                table,
                filter: `user_id=eq.${user.id}`,
              },
              schedule,
            ),
          isAlive: () => mounted.current && !stopped,
          // Realtime can miss changes while disconnected. Re-read
          // the source of truth on initial subscribe and reconnect.
          onSubscribed: schedule,
        });
      })
      .catch(() => {});

    return () => {
      stopped = true;
      subscription?.stop();

      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [table, topic, enabled, event, debounceMs]);
}

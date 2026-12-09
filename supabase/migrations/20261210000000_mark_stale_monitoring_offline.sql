begin;

-- ============================================================
-- MARK STALE DEVICES OFFLINE
-- ============================================================
-- `"ESP32 Status"` only ever changes when the unit writes to the
-- table, so a unit that dies stays 'Online' forever. The admin
-- dashboard reads that column directly (adminService.ts), which
-- is why dead devices still render as Online.
--
-- `set_monitoring_heartbeat_expires_at` already computes
-- `heartbeat_expires_at = "ESP32 Last seen" + 15s` on every write,
-- and `notificationService.ts` documents that a server-side
-- heartbeat cron owns the Offline flip. That job was never
-- created; this migration creates it.
--
-- Design notes:
--   * Threshold: 30s of silence. The firmware heartbeats every
--     5s, so this is six missed beats.
--   * Guarded by `"ESP32 Status" = 'Online'`, so each outage
--     produces exactly one UPDATE - no write churn while idle.
--   * `record_monitoring_history` early-returns unless
--     NEW."ESP32 Status" = 'Online', so flips never pollute
--     monitoring_history.
--   * `set_monitoring_heartbeat_expires_at` recomputes
--     heartbeat_expires_at from "ESP32 Last seen" on the flip;
--     the value is unchanged, so no data is rewritten.
--   * `monitoring` is in the supabase_realtime publication, so
--     the flip reaches connected clients over the existing
--     postgres_changes subscription.
--   * No columns, types, or constraints change.
-- ============================================================

create or replace function public.mark_monitoring_offline(
  stale_after interval default interval '30 seconds'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  flipped integer;
begin
  with stale as (
    update public.monitoring m
       set "ESP32 Status" = 'Offline'
     where m."ESP32 Status" = 'Online'
       and coalesce(m."ESP32 Last seen", m.heartbeat_expires_at)
             < now() - stale_after
    returning 1
  )
  select count(*)::int
    into flipped
    from stale;

  return flipped;
end;
$function$;

-- Only trusted callers need this; the cron job runs as the owner.
revoke all on function public.mark_monitoring_offline(interval)
  from public, anon, authenticated;
grant execute on function public.mark_monitoring_offline(interval)
  to service_role;

-- Idempotent: drop any previous copy of the job before scheduling.
select cron.unschedule(jobid)
  from cron.job
 where jobname = 'mark-stale-monitoring-offline';

-- Every 30s: worst-case detection is ~60s after the last heartbeat.
select cron.schedule(
  'mark-stale-monitoring-offline',
  '30 seconds',
  $job$select public.mark_monitoring_offline()$job$
);

-- Backfill: rows already stale as of this migration flip now.
select public.mark_monitoring_offline();

notify pgrst, 'reload schema';

commit;

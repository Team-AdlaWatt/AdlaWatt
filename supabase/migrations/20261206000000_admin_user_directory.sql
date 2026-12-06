-- ============================================================
-- ADMIN USER DIRECTORY (role-gated, per-user detail)
-- ============================================================
--
-- Context: the admin Users tab used to call
-- `get_admin_fleet_users()` (pseudonymized, aggregates-only) via a
-- direct `public.users` select in the app. `public.users` is
-- RLS-scoped to `id = auth.uid()` (see 20261007000000_user_roles.sql),
-- so the admin only ever saw its own row. That is a data-access
-- bug, not a data problem: the rows exist, the anon key just
-- cannot read them.
--
-- This migration intentionally supersedes the aggregates-only
-- privacy contract for `role = 'admin'`. The admin dashboard now
-- lists every account (username + email) and opens a per-user
-- detail panel, per the product decision that the Terms &
-- Conditions cover system-data access for research. Data still
-- only leaves the server through SECURITY DEFINER functions that
-- verify the caller is `role = 'admin'`, so a household session
-- can never call them.
--
-- Note on T&C: §8 says hardware/system data is "not used to
-- identify individual users"; this function exposes account
-- identifiers alongside system data to admins only. Keep that
-- nuance in mind if the policy text is revised.
--
-- Functions:
--   get_admin_users()
--     Directory of every auth account, LEFT JOINed to
--     public.users + public.monitoring + 24h history stats.
--     Non-admins first, newest accounts first. Returns a JSON
--     array, or NULL when the caller is not an admin.
--
--   get_admin_user_detail(p_user_id uuid, p_hours integer)
--     Profile + live device snapshot + windowed history
--     summary + bucketed series for one account. Raises
--     'admin only' for non-admins and 'user not found' for
--     unknown ids.
--
-- Safe to run again: functions are CREATE OR REPLACE and the
-- index is IF NOT EXISTS. No table is modified and no row is
-- deleted.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Directory
-- ------------------------------------------------------------

create or replace function public.get_admin_users()
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  with admin_gate as (
    select exists (
      select 1
      from public.users u
      where u.id = auth.uid()
        and u.role = 'admin'
    ) as ok
  ),
  directory as (
    select
      au.id,
      pu.username,
      au.email,
      coalesce(pu.role, 'household') as role,
      au.created_at,
      coalesce(pu.onboarding_completed, false) as onboarding_completed,
      m.monitor_id,
      m.device_status,
      m.battery_level,
      m.last_seen,
      stats.last_recorded_at,
      coalesce(stats.samples_24h, 0) as samples_24h
    from auth.users au
    left join public.users pu on pu.id = au.id
    left join public.monitoring m on m.user_id = au.id
    left join lateral (
      select
        max(h.recorded_at) as last_recorded_at,
        count(*) filter (
          where h.recorded_at >= now() - interval '24 hours'
        ) as samples_24h
      from public.monitoring_history h
      where h.user_id = au.id
    ) stats on true
  )
  select case
    when (select ok from admin_gate) then (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', d.id,
            'username', d.username,
            'email', d.email,
            'role', d.role,
            'created_at', d.created_at,
            'onboarding_completed', d.onboarding_completed,
            'monitor_id', d.monitor_id,
            'device_status', d.device_status,
            'battery_level', d.battery_level,
            'last_seen', d.last_seen,
            'last_recorded_at', d.last_recorded_at,
            'samples_24h', d.samples_24h
          )
          order by
            (d.role = 'admin'),
            d.created_at desc nulls last,
            d.id
        ),
        '[]'::jsonb
      )
      from directory d
    )
    else null::jsonb
  end;
$function$;

-- ------------------------------------------------------------
-- 2. Per-user detail
-- ------------------------------------------------------------

create or replace function public.get_admin_user_detail(
  p_user_id uuid,
  p_hours integer default 24
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_hours integer;
  v_bucket interval;
  v_bucket_hours integer;
  v_profile jsonb;
  v_live jsonb;
  v_summary jsonb;
  v_series jsonb;
begin
  if not exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  ) then
    raise exception 'admin only';
  end if;

  v_hours := least(greatest(coalesce(p_hours, 24), 1), 720);

  v_bucket := case
    when v_hours <= 24 then interval '1 hour'
    when v_hours <= 168 then interval '6 hours'
    else interval '1 day'
  end;

  v_bucket_hours := case
    when v_hours <= 24 then 1
    when v_hours <= 168 then 6
    else 24
  end;

  select jsonb_build_object(
    'id', au.id,
    'username', pu.username,
    'email', au.email,
    'role', coalesce(pu.role, 'household'),
    'created_at', au.created_at,
    'onboarding_completed', coalesce(pu.onboarding_completed, false)
  )
  into v_profile
  from auth.users au
  left join public.users pu on pu.id = au.id
  where au.id = p_user_id;

  if v_profile is null then
    raise exception 'user not found';
  end if;

  select jsonb_build_object(
    'monitor_id', m.monitor_id,
    'battery_level', m.battery_level,
    'battery_status', m.battery_status,
    'device_status', m.device_status,
    'last_seen', m.last_seen,
    'voltage', m.voltage,
    'current_load', m.current_load,
    'solar_input', m.solar_input,
    'interior_temp', m.interior_temp,
    'time_remaining', m.time_remaining,
    'energy_input_wh', m.cumulative_energy_input_wh,
    'energy_output_wh', m.cumulative_energy_output_wh
  )
  into v_live
  from public.monitoring m
  where m.user_id = p_user_id;

  select jsonb_build_object(
    'sample_count', count(*),
    'first_at', min(h.recorded_at),
    'last_at', max(h.recorded_at),
    'avg_battery', round(avg(h.battery_level)::numeric, 1),
    'min_battery', min(h.battery_level),
    'max_battery', max(h.battery_level),
    'avg_voltage', round(avg(h.voltage)::numeric, 2),
    'solar_wh', round(coalesce(sum(h.energy_input_wh), 0)::numeric, 1),
    'load_wh', round(coalesce(sum(h.energy_output_wh), 0)::numeric, 1),
    'avg_current_load', round(avg(h.current_load)::numeric, 1),
    'peak_current_load', max(h.current_load),
    'avg_interior_temp', round(avg(h.interior_temp)::numeric, 1),
    'max_interior_temp', max(h.interior_temp),
    'online_samples', count(*) filter (where h.device_status = 'Online'),
    'offline_samples', count(*) filter (where h.device_status = 'Offline'),
    'low_battery_samples', count(*) filter (
      where h.battery_level is not null and h.battery_level < 20
    )
  )
  into v_summary
  from public.monitoring_history h
  where h.user_id = p_user_id
    and h.recorded_at >= now() - make_interval(hours => v_hours);

  with filtered as (
    select
      date_bin(
        v_bucket,
        h.recorded_at,
        date_trunc('day', now())
      ) as bucket_start,
      h.battery_level,
      h.current_load,
      h.energy_input_wh,
      h.energy_output_wh
    from public.monitoring_history h
    where h.user_id = p_user_id
      and h.recorded_at >= now() - make_interval(hours => v_hours)
  ),
  series as (
    select generate_series(
      date_bin(
        v_bucket,
        now() - make_interval(hours => v_hours),
        date_trunc('day', now())
      ),
      date_bin(v_bucket, now(), date_trunc('day', now())),
      v_bucket
    ) as bucket_start
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bucket_start', s.bucket_start,
        'avg_battery', round(avg(f.battery_level)::numeric, 1),
        'min_battery', min(f.battery_level),
        'max_battery', max(f.battery_level),
        'solar_wh', round(coalesce(sum(f.energy_input_wh), 0)::numeric, 1),
        'avg_load_w', round(avg(f.current_load)::numeric, 1),
        'load_wh', round(coalesce(sum(f.energy_output_wh), 0)::numeric, 1),
        'sample_count', count(f.bucket_start)
      )
      order by s.bucket_start
    ),
    '[]'::jsonb
  )
  into v_series
  from series s
  left join filtered f on f.bucket_start = s.bucket_start;

  return jsonb_build_object(
    'hours', v_hours,
    'bucket_hours', v_bucket_hours,
    'profile', v_profile,
    'live', coalesce(v_live, '{}'::jsonb),
    'summary', v_summary,
    'series', v_series
  );
end;
$function$;

-- ------------------------------------------------------------
-- 3. Per-user history index
-- ------------------------------------------------------------

create index if not exists monitoring_history_user_recorded_idx
  on public.monitoring_history (user_id, recorded_at desc);

-- ------------------------------------------------------------
-- 4. Grants (authenticated only; the admin gate is in-function)
-- ------------------------------------------------------------

revoke all on function public.get_admin_users() from public, anon, authenticated;
grant execute on function public.get_admin_users() to authenticated;

revoke all on function public.get_admin_user_detail(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_admin_user_detail(uuid, integer) to authenticated;

-- ------------------------------------------------------------
-- 5. Retire the pseudonymized directory
-- ------------------------------------------------------------

do $do$
begin
  if to_regprocedure('public.get_admin_fleet_users()') is not null then
    execute $c$comment on function public.get_admin_fleet_users() is 'Deprecated: superseded by get_admin_users() (admin user directory). Kept for rollback; no app caller.'$c$;
  end if;
end;
$do$;

commit;

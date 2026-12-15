-- ============================================================
-- AdlaWatt: analytics peak series RPC
-- Run this file MANUALLY in the Supabase SQL editor.
-- It only ADDS one function (security invoker) and one index.
-- It does not change any existing table, column, or data.
--
-- Groups monitoring_history in the database (not in the app),
-- so the app never hits the row limit fetching raw history.
--
-- Columns used (confirmed against the live schema):
--   monitoring_history.recorded_at  timestamptz (snapshot time)
--   monitoring_history.monitor_id   bigint
--   monitoring_history.user_id      uuid (owner, RLS enforced)
--   monitoring_history.solar_input  numeric (W)
--   monitoring_history.current_load numeric (W)
--
-- Behavior:
--   * Only the signed-in user's rows (user_id = auth.uid()).
--     When p_monitor_id is given, only that monitor's rows.
--   * One row per Philippine-time (Asia/Manila) period.
--     Weeks start on Monday (Postgres date_trunc('week')).
--   * solar_peak_w / load_peak_w = MAX watts in that period.
--   * Periods with no rows still appear (LEFT JOIN series),
--     with NULL peaks -- the app renders those as gaps, never 0.
--     A real 0 W reading stays 0.
--   * Windows ending at the current period:
--       day   -> last 30 days
--       week  -> last ~13 weeks (90 days)
--       month -> last 12 months
--       year  -> last 5 years
-- ============================================================

create or replace function public.get_analytics_peak_series(
  p_frequency text default 'day',
  p_monitor_id bigint default null
)
returns table (
  period_start timestamptz,
  period_label text,
  solar_peak_w numeric,
  load_peak_w numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_frequency  text := lower(coalesce(p_frequency, 'day'));
  v_trunc      text;
  v_step       interval;
  v_now_local  timestamp := now() at time zone 'Asia/Manila';
  v_start_local timestamp;
  v_end_local  timestamp;
begin
  if v_frequency in ('daily', 'day', 'days') then
    v_trunc := 'day';
    v_step := interval '1 day';
    v_start_local := date_trunc('day', v_now_local - interval '29 days');
  elsif v_frequency in ('weekly', 'week', 'weeks') then
    v_trunc := 'week';
    v_step := interval '1 week';
    v_start_local := date_trunc('week', v_now_local - interval '89 days');
  elsif v_frequency in ('monthly', 'month', 'months') then
    v_trunc := 'month';
    v_step := interval '1 month';
    v_start_local := date_trunc('month', v_now_local - interval '11 months');
  elsif v_frequency in ('yearly', 'year', 'years') then
    v_trunc := 'year';
    v_step := interval '1 year';
    v_start_local := date_trunc('year', v_now_local - interval '4 years');
  else
    raise exception 'Invalid frequency "%". Use day, week, month, or year.', p_frequency
      using errcode = '22023';
  end if;

  v_end_local := date_trunc(v_trunc, v_now_local);

  return query
  with periods as (
    select gs as period_local
    from generate_series(v_start_local, v_end_local, v_step) as gs
  ),
  peaks as (
    select
      date_trunc(v_trunc, mh.recorded_at at time zone 'Asia/Manila') as period_local,
      max(mh.solar_input)  as solar_peak_w,
      max(mh.current_load) as load_peak_w
    from public.monitoring_history mh
    where mh.user_id = auth.uid()
      and (p_monitor_id is null or mh.monitor_id = p_monitor_id)
      and mh.recorded_at >= (v_start_local at time zone 'Asia/Manila')
      and mh.recorded_at < ((v_end_local + v_step) at time zone 'Asia/Manila')
    group by 1
  )
  select
    (p.period_local at time zone 'Asia/Manila') as period_start,
    case v_trunc
      when 'day'   then to_char(p.period_local, 'Mon FMDD')
      when 'week'  then 'Wk ' || to_char(p.period_local, 'Mon DD')
      when 'month' then to_char(p.period_local, 'Mon YYYY')
      when 'year'  then to_char(p.period_local, 'YYYY')
    end as period_label,
    pk.solar_peak_w,
    pk.load_peak_w
  from periods p
  left join peaks pk on pk.period_local = p.period_local
  order by p.period_local;
end;
$$;

grant execute on function public.get_analytics_peak_series(text, bigint)
  to authenticated;

-- Additive index so the RPC above stays fast as history grows.
create index if not exists monitoring_history_peak_idx
  on public.monitoring_history (user_id, monitor_id, recorded_at desc);

notify pgrst, 'reload schema';

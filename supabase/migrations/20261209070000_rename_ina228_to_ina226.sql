begin;

-- ============================================================
-- Correction: the sensor model is INA226, not INA228.
--
-- Renames only (metadata + string values); nothing destroyed:
--   * public.monitoring: 13 "INA228 ..." columns -> "INA226 ..."
--   * public.monitoring: constraint
--       monitoring_ina228_load_battery_status_check
--       -> monitoring_ina226_load_battery_status_check
--   * public.components: 'INA228 Solar' / 'INA228 Load'
--     (+ legacy 'INA228 (Input)' / 'INA228 (Output)' aliases)
--   * public.create_default_components(): canonical seed list
--   * public.report_component_status(): accepted names, with
--     'INA228 ...' kept as a legacy input alias so already-flashed
--     devices keep reporting until the firmware is updated.
--
-- Safe:
--   * ALTER TABLE ... RENAME COLUMN is metadata-only, atomic inside
--     begin;...commit;, no table rewrite, no data change; Postgres
--     rewrites constraint/index/RLS references automatically.
--   * Column/constraint renames are guarded by information_schema /
--     pg_constraint checks, so this is idempotent and safe to re-run
--     (or to run after a manual rename).
--   * components merge is collision-safe against the unique
--     (user_id, component_name) key; active status is preserved.
--   * CREATE OR REPLACE FUNCTION keeps SECURITY DEFINER,
--     search_path and existing grants.
-- ============================================================

-- ------------------------------------------------------------
-- 1) public.monitoring : 13 raw column renames
-- ------------------------------------------------------------
do $$
declare
  pair record;
begin
  for pair in
    select *
    from (values
      ('INA228 Voltage Percentage',          'INA226 Voltage Percentage'),
      ('INA228 Load Battery status',         'INA226 Load Battery status'),
      ('INA228 Load battery time remaining', 'INA226 Load battery time remaining'),
      ('INA228 Solar Side input',            'INA226 Solar Side input'),
      ('INA228 Solar Side timer',            'INA226 Solar Side timer'),
      ('INA228 Solar Side voltage',          'INA226 Solar Side voltage'),
      ('INA228 Solar Side current',          'INA226 Solar Side current'),
      ('INA228 Load Side total energy',      'INA226 Load Side total energy'),
      ('INA228 Solar Side solar status',     'INA226 Solar Side solar status'),
      ('INA228 Load Side battery load',      'INA226 Load Side battery load'),
      ('INA228 Load Side dod_status',        'INA226 Load Side dod_status'),
      ('INA228 Voltage',                     'INA226 Voltage'),
      ('INA228 Load Side battery watt_hour', 'INA226 Load Side battery watt_hour')
    ) as p(old_name, new_name)
  loop
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'monitoring'
        and column_name = pair.old_name
    ) and not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'monitoring'
        and column_name = pair.new_name
    ) then
      execute format(
        'alter table public.monitoring rename column %I to %I',
        pair.old_name,
        pair.new_name
      );
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------
-- 2) public.monitoring : constraint name
--    (Postgres already rewrote its body to the renamed columns)
-- ------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.monitoring'::regclass
      and conname = 'monitoring_ina228_load_battery_status_check'
  ) and not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.monitoring'::regclass
      and conname = 'monitoring_ina226_load_battery_status_check'
  ) then
    alter table public.monitoring
      rename constraint monitoring_ina228_load_battery_status_check
      to monitoring_ina226_load_battery_status_check;
  end if;
end $$;

-- ------------------------------------------------------------
-- 3) public.components : rename rows, merge if the target exists
-- ------------------------------------------------------------
do $$
declare
  pair record;
begin
  for pair in
    select *
    from (values
      ('INA228 Solar',    'INA226 Solar'),
      ('INA228 Load',     'INA226 Load'),
      ('INA228 (Input)',  'INA226 Solar'),
      ('INA228 (Output)', 'INA226 Load')
    ) as p(old_name, new_name)
  loop
    -- keep "active" if either spelling was active
    update public.components target
    set status = coalesce(target.status, false)
                 or coalesce(source.status, false)
    from public.components source
    where target.user_id = source.user_id
      and target.component_name = pair.new_name
      and source.component_name = pair.old_name;

    -- otherwise rename in place
    update public.components c
    set component_name = pair.new_name
    where c.component_name = pair.old_name
      and not exists (
        select 1
        from public.components x
        where x.user_id = c.user_id
          and x.component_name = pair.new_name
      );

    -- drop any leftover alias rows (already merged above)
    delete from public.components
    where component_name = pair.old_name;
  end loop;
end $$;

-- ------------------------------------------------------------
-- 4) public.create_default_components : INA226 seed list
-- ------------------------------------------------------------
create or replace function public.create_default_components(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.components (user_id, component_name, status)
  select
    target_user_id,
    canonical.component_name,
    false
  from (values
    ('ESP32'),
    ('INA226 Solar'),
    ('INA226 Load'),
    ('DHT11'),
    ('DHT22'),
    ('DS3231 RTC'),
    ('Relay Module 5V 1 Channel'),
    ('5V DC Fan'),
    ('SPI TFT Display')
  ) as canonical(component_name)
  on conflict (user_id, component_name) do nothing;
end;
$function$;

-- ------------------------------------------------------------
-- 5) public.report_component_status : INA226 + legacy alias
-- ------------------------------------------------------------
create or replace function public.report_component_status(
  p_monitor_id bigint,
  p_component_name text,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id public.components.user_id%type;
begin
  if p_monitor_id is null or p_component_name is null or p_active is null then
    raise exception 'monitor_id, component_name and active are required';
  end if;

  -- Backward-compatible input aliases. public.components stores the
  -- canonical INA226 names; INA228 is accepted until firmware updates.
  if p_component_name = 'ESP32-S3' then
    p_component_name := 'ESP32';
  elsif p_component_name in ('INA228 Solar', 'INA228 (Input)') then
    p_component_name := 'INA226 Solar';
  elsif p_component_name in ('INA228 Load', 'INA228 (Output)') then
    p_component_name := 'INA226 Load';
  end if;

  if p_component_name not in (
    'ESP32',
    'INA226 Solar',
    'INA226 Load',
    'DHT11',
    'DHT22',
    'DS3231 RTC',
    'Relay Module 5V 1 Channel',
    '5V DC Fan',
    'SPI TFT Display'
  ) then
    raise exception 'Unknown component: %', p_component_name;
  end if;

  select m.user_id
  into v_user_id
  from public.monitoring m
  where m.monitor_id = p_monitor_id;

  if v_user_id is null then
    return;
  end if;

  update public.components c
  set status = p_active
  where c.user_id = v_user_id
    and c.component_name = p_component_name
    and c.status is distinct from p_active;
end;
$function$;

-- ------------------------------------------------------------
-- 6) public.record_monitoring_history : trigger that maps NEW.*
--    raw columns into monitoring_history. It is not defined in
--    this repo's migrations, so rewrite its body in place when it
--    still references the old column names. This preserves
--    SECURITY DEFINER, search_path, body and existing grants.
-- ------------------------------------------------------------
do $$
declare
  fn_def text;
begin
  select pg_get_functiondef(p.oid)
  into fn_def
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and p.proname = 'record_monitoring_history'
  limit 1;

  if fn_def is not null and position('INA228' in fn_def) > 0 then
    execute replace(fn_def, 'INA228', 'INA226');
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

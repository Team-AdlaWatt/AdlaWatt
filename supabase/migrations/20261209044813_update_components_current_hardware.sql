begin;

-- Canonical hardware reported by integrated_firmware.ino and rendered by
-- src/app/dashboard/components.tsx. Reconcile per-user rows without resetting
-- status on components that already exist.
create temp table canonical_components (
  component_name text primary key
) on commit drop;

insert into canonical_components (component_name)
values
  ('ESP32'),
  ('INA228 Solar'),
  ('INA228 Load'),
  ('DHT11'),
  ('DHT22'),
  ('DS3231 RTC'),
  ('Relay Module 5V 1 Channel'),
  ('5V DC Fan'),
  ('SPI TFT Display');

-- Collision-safe alias reconciliation. Existing canonical rows win, active
-- status is preserved if either spelling was active, and source aliases are
-- removed. The unique key is (user_id, component_name).
do $$
declare
  alias record;
begin
  for alias in
    select *
    from (values
      ('ESP32-S3', 'ESP32'),
      ('INA228 (Input)', 'INA228 Solar'),
      ('INA228 (Output)', 'INA228 Load')
    ) as aliases(old_name, new_name)
  loop
    update public.components source
    set component_name = alias.new_name
    where source.component_name = alias.old_name
      and not exists (
        select 1
        from public.components target
        where target.user_id = source.user_id
          and target.component_name = alias.new_name
      );

    update public.components target
    set status = target.status or source.status
    from public.components source
    where target.user_id = source.user_id
      and target.component_name = alias.new_name
      and source.component_name = alias.old_name;

    delete from public.components
    where component_name = alias.old_name;
  end loop;
end $$;

-- This table tracks installed system components, not custom electronics.
-- Remove legacy sensors/components that are not part of current hardware.
delete from public.components component
where not exists (
  select 1
  from canonical_components canonical
  where canonical.component_name = component.component_name
);

-- Ensure every user has every current component. Never overwrite existing
-- component_id/user_id/component_name/status; newly added rows start inactive.
insert into public.components (user_id, component_name, status)
select
  app_user.id,
  canonical.component_name,
  false
from public.users app_user
cross join canonical_components canonical
on conflict (user_id, component_name) do nothing;

-- New accounts must receive the same canonical components. Replace the legacy
-- seed list without changing SECURITY DEFINER/search_path/grants.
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
    ('INA228 Solar'),
    ('INA228 Load'),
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

-- public.report_component_status previously accepted only an obsolete subset.
-- Keep SECURITY DEFINER/search_path/grants and all lookup/update behavior; only
-- reconcile the accepted component-name list with canonical_components above.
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

  -- Backward-compatible input alias; public.components stores only 'ESP32'.
  if p_component_name = 'ESP32-S3' then
    p_component_name := 'ESP32';
  end if;

  if p_component_name not in (
    'ESP32',
    'INA228 Solar',
    'INA228 Load',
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

commit;

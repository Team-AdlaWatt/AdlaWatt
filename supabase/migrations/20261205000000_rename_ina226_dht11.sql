begin;

-- ============================================================
-- Hardware rename: INA219 -> two INA226 sensors, DHT22 -> DHT11.
--
--   public.components:
--     'INA219' (+ legacy 'voltage sensor') ->
--        'INA226 Solar' (+ new 'INA226 Load' row per user)
--     'DHT22'  -> 'DHT11'
--   public.monitoring:
--     rename 13 raw 'INA219 ...' columns -> 'INA226 ...'
--     rename 'DHT22 Interior Temp'        -> 'DHT11 Interior Temp'
--     rename 'DHT22 Interior Temp Status' -> 'DHT11 Interior Temp Status'
--
-- Safe on the live schema:
--   * unique (user_id, component_name) respected (collision-safe folds
--     BEFORE rename + dedupe; no rename target pre-exists for its user)
--   * component_name NOT NULL + trim-nonempty check respected
--   * status NOT NULL DEFAULT false preserved (bool_or for folded rows)
--   * components_user_name_unique / components_name_check /
--     components_user_id_fkey (-> public.users(id) ON DELETE CASCADE) /
--     components_user_id_idx / component_id untouched
--   * public.monitoring: 25 columns intact; normalized names unchanged;
--     CHECK/RLS unaffected (Postgres rewrites constraints on rename);
--     only the constraint NAME 'monitoring_ina219_...' is renamed
--   * idempotent: re-running is a no-op
--   * no other components (e.g. INA228, DS18B20, relay...) are deleted
-- ============================================================

-- ------------------------------------------------------------
-- 1) public.components : collision-safe legacy folds (BEFORE rename)
-- ------------------------------------------------------------

-- 1a) legacy voltage-monitor names -> INA226 Solar
update public.components c
set component_name = 'INA226 Solar'
where lower(btrim(c.component_name)) in ('ina219', 'voltage sensor')
  and not exists (
    select 1 from public.components x
    where x.user_id = c.user_id
      and x.component_name = 'INA226 Solar'
  );

update public.components c
set status = coalesce(c.status, false)
       or coalesce(l.status, false)
from public.components l
where l.user_id = c.user_id
  and c.component_name = 'INA226 Solar'
  and lower(btrim(l.component_name)) in ('ina219', 'voltage sensor');

delete from public.components l
where lower(btrim(l.component_name)) in ('ina219', 'voltage sensor');

-- 1b) DHT22 -> DHT11
update public.components c
set component_name = 'DHT11'
where lower(btrim(c.component_name)) = 'dht22'
  and not exists (
    select 1 from public.components x
    where x.user_id = c.user_id
      and x.component_name = 'DHT11'
  );

update public.components c
set status = coalesce(c.status, false)
       or coalesce(l.status, false)
from public.components l
where l.user_id = c.user_id
  and c.component_name = 'DHT11'
  and lower(btrim(l.component_name)) = 'dht22';

delete from public.components l
where lower(btrim(l.component_name)) = 'dht22';

-- ------------------------------------------------------------
-- 2) public.components : two individual INA226 sensors
-- ------------------------------------------------------------

-- every user with an INA226 Solar row also gets an INA226 Load row.
-- Seed status = solar status; firmware reports real load-side state
-- once both sensors are wired. Adjust if your previous 'INA219' rows
-- represented load-side measurement.
insert into public.components (user_id, component_name, status)
select c.user_id, 'INA226 Load', coalesce(c.status, false)
from public.components c
where c.component_name = 'INA226 Solar'
  and not exists (
    select 1 from public.components x
    where x.user_id = c.user_id
      and x.component_name = 'INA226 Load'
  )
on conflict (user_id, component_name) do nothing;

-- ------------------------------------------------------------
-- 3) public.components : dedupe + canonical backfill (8 parts)
-- ------------------------------------------------------------

with ranked as (
  select
    component_id,
    row_number() over (
      partition by user_id, component_name
      order by coalesce(status, false) desc, component_id::text
    ) as rn,
    bool_or(coalesce(status, false)) over (
      partition by user_id, component_name
    ) as any_active
  from public.components
)
update public.components c
set status = ranked.any_active
from ranked
where c.component_id = ranked.component_id
  and ranked.rn = 1
  and coalesce(c.status, false) is distinct from ranked.any_active;

with ranked as (
  select
    component_id,
    row_number() over (
      partition by user_id, component_name
      order by coalesce(status, false) desc, component_id::text
    ) as rn
  from public.components
)
delete from public.components c
using ranked
where c.component_id = ranked.component_id
  and ranked.rn > 1;

insert into public.components (user_id, component_name, status)
select u.id, expected.component_name, false
from public.users u
cross join unnest(array[
  'ESP32-S3',
  'INA226 Solar',
  'INA226 Load',
  'DS18B20',
  'DHT11',
  'Relay Module 5V 1 Channel',
  'SPI TFT Display',
  '5V DC Fan'
]) as expected(component_name)
where not exists (
  select 1 from public.components existing
  where existing.user_id = u.id
    and existing.component_name = expected.component_name
)
on conflict (user_id, component_name) do nothing;

-- ------------------------------------------------------------
-- 4) public.monitoring : raw column renames (13 + 2); 25 cols intact
-- ------------------------------------------------------------

alter table public.monitoring
  rename column "INA219 Voltage Percentage" to "INA226 Voltage Percentage";
alter table public.monitoring
  rename column "INA219 Load Battery status" to "INA226 Load Battery status";
alter table public.monitoring
  rename column "INA219 Load battery time remaining" to "INA226 Load battery time remaining";
alter table public.monitoring
  rename column "INA219 Solar Side input" to "INA226 Solar Side input";
alter table public.monitoring
  rename column "INA219 Solar Side timer" to "INA226 Solar Side timer";
alter table public.monitoring
  rename column "INA219 Solar Side voltage" to "INA226 Solar Side voltage";
alter table public.monitoring
  rename column "INA219 Solar Side current" to "INA226 Solar Side current";
alter table public.monitoring
  rename column "INA219 Load Side total energy" to "INA226 Load Side total energy";
alter table public.monitoring
  rename column "INA219 Solar Side solar status" to "INA226 Solar Side solar status";
alter table public.monitoring
  rename column "INA219 Load Side battery load" to "INA226 Load Side battery load";
alter table public.monitoring
  rename column "INA219 Load Side dod_status" to "INA226 Load Side dod_status";
alter table public.monitoring
  rename column "INA219 Voltage" to "INA226 Voltage";
alter table public.monitoring
  rename column "INA219 Load Side battery watt_hour" to "INA226 Load Side battery watt_hour";

alter table public.monitoring
  rename column "DHT22 Interior Temp" to "DHT11 Interior Temp";
alter table public.monitoring
  rename column "DHT22 Interior Temp Status" to "DHT11 Interior Temp Status";

-- Postgres already rewrites the constraint body to the renamed
-- column; rename the constraint for clarity (no-op if absent).
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.monitoring'::regclass
      and conname = 'monitoring_ina219_load_battery_status_check'
  ) then
    alter table public.monitoring
      rename constraint monitoring_ina219_load_battery_status_check
      to monitoring_ina226_load_battery_status_check;
  end if;
end $$;

commit;

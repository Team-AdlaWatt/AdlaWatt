begin;

-- ============================================================
-- Correction: sensor model is INA228, not INA226.
--
-- Renames ONLY (no data value changes; nothing destroyed):
--   * my applied 'INA226'  -> 'INA228'
--   * legacy 'INA219'/'INA216'/'voltage sensor' are already
--     gone / not renamed here; app normalization still folds
--     them; nothing named 'INA216' exists.
--   * 'DHT11' UNCHANGED.
--
--   public.components:
--     'INA226 Solar' -> 'INA228 Solar'   (choice A)
--     'INA226 Load'  -> 'INA228 Load'
--     existing 'INA228 (Input)' / 'INA228 (Output)' /
--     'Buck Converter' / 'DS18B20 (Battery|Solar)' UNTOUCHED
--   public.monitoring:
--     rename 13 raw 'INA226 ...' columns -> 'INA228 ...'
--     constraint 'monitoring_ina226_load_battery_status_check'
--       -> 'monitoring_ina228_load_battery_status_check'
--
-- Safe:
--   * ALTER TABLE ... RENAME COLUMN: metadata-only, atomic in
--     begin;...commit;, no table rewrite, no data change,
--     reversible; Postgres rewrites constraint/index/RLS refs.
--   * unique (user_id, component_name) respected; no target
--     name pre-exists for its user; no collisions.
--   * NOT NULL / trim-nonempty check / FK -> public.users(id)
--     ON DELETE CASCADE / index / component_id / 25-column
--     public.monitoring contract / CHECK / RLS / 'Cycle' /
--     'DHT11' all untouched; no other tables; no create/drop;
--     no inserts/deletes in THIS migration; idempotent.
-- NOTE: INA228 hardware is not INA226/INA219 (register map /
--   scales / calibration differ); firmware is SKIPPED and not
--   verified; ingestion must emit 'INA228 ...' / 'DHT11 ...'.
-- ============================================================

-- ------------------------------------------------------------
-- public.components : individual sensor names (choice A)
-- ------------------------------------------------------------

update public.components
set component_name = 'INA228 Solar'
where component_name = 'INA226 Solar';

update public.components
set component_name = 'INA228 Load'
where component_name = 'INA226 Load';

-- defensive: fold any leftover 'INA226' -> 'INA228 Solar'
update public.components c
set component_name = 'INA228 Solar'
where c.component_name = 'INA226'
  and not exists (
    select 1 from public.components x
    where x.user_id = c.user_id
      and x.component_name = 'INA228 Solar'
  );

-- ------------------------------------------------------------
-- public.monitoring : raw column renames (13); DHT11 intact
-- ------------------------------------------------------------

alter table public.monitoring
  rename column "INA226 Voltage Percentage" to "INA228 Voltage Percentage";
alter table public.monitoring
  rename column "INA226 Load Battery status" to "INA228 Load Battery status";
alter table public.monitoring
  rename column "INA226 Load battery time remaining" to "INA228 Load battery time remaining";
alter table public.monitoring
  rename column "INA226 Solar Side input" to "INA228 Solar Side input";
alter table public.monitoring
  rename column "INA226 Solar Side timer" to "INA228 Solar Side timer";
alter table public.monitoring
  rename column "INA226 Solar Side voltage" to "INA228 Solar Side voltage";
alter table public.monitoring
  rename column "INA226 Solar Side current" to "INA228 Solar Side current";
alter table public.monitoring
  rename column "INA226 Load Side total energy" to "INA228 Load Side total energy";
alter table public.monitoring
  rename column "INA226 Solar Side solar status" to "INA228 Solar Side solar status";
alter table public.monitoring
  rename column "INA226 Load Side battery load" to "INA228 Load Side battery load";
alter table public.monitoring
  rename column "INA226 Load Side dod_status" to "INA228 Load Side dod_status";
alter table public.monitoring
  rename column "INA226 Voltage" to "INA228 Voltage";
alter table public.monitoring
  rename column "INA226 Load Side battery watt_hour" to "INA228 Load Side battery watt_hour";

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.monitoring'::regclass
      and conname = 'monitoring_ina226_load_battery_status_check'
  ) then
    alter table public.monitoring
      rename constraint monitoring_ina226_load_battery_status_check
      to monitoring_ina228_load_battery_status_check;
  end if;
end $$;

commit;

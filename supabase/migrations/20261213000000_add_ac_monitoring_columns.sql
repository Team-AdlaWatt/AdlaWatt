-- ============================================================
-- Add AC output monitoring (PZEM-004T on inverter output)
--   public.monitoring         (live)    : ac_voltage, ac_current
--   public.monitoring_history (history) : ac_voltage, ac_current
--
-- Nullable, no default: NULL = no AC sensor / no reading yet,
-- so absence is never faked as a real 0 reading.
-- Units: ac_voltage = volts (V), ac_current = amps (A).
-- Additive only (ADD COLUMN IF NOT EXISTS) -- idempotent,
-- safe to re-run, no existing column/data changed.
-- ============================================================

begin;

alter table public.monitoring
  add column if not exists ac_voltage numeric(10,2),
  add column if not exists ac_current numeric(10,2);

alter table public.monitoring_history
  add column if not exists ac_voltage numeric(10,2),
  add column if not exists ac_current numeric(10,2);

comment on column public.monitoring.ac_voltage is
  'Inverter AC output voltage (V) from PZEM-004T; null until sensor is fitted';
comment on column public.monitoring.ac_current is
  'Inverter AC output current (A) from PZEM-004T; null until sensor is fitted';
comment on column public.monitoring_history.ac_voltage is
  'Copied from monitoring.ac_voltage at snapshot time';
comment on column public.monitoring_history.ac_current is
  'Copied from monitoring.ac_current at snapshot time';

-- Same non-negative rule as the other measured columns.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'monitoring_ac_nonneg') then
    alter table public.monitoring
      add constraint monitoring_ac_nonneg
      check ((ac_voltage is null or ac_voltage >= 0)
         and (ac_current is null or ac_current >= 0));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'monitoring_history_ac_nonneg') then
    alter table public.monitoring_history
      add constraint monitoring_history_ac_nonneg
      check ((ac_voltage is null or ac_voltage >= 0)
         and (ac_current is null or ac_current >= 0));
  end if;
end $$;

-- ============================================================
-- TODO (follow-up, needs the live function body):
-- History rows are written by record_monitoring_snapshot() /
-- record_monitoring_history(), which live only in the deployed
-- database (not in these migration files). Until its INSERT
-- also copies ac_voltage / ac_current from the live row, the
-- new monitoring_history columns stay null.
--
-- To finish this: fetch the current definition with
--   select pg_get_functiondef(p.oid)
--   from pg_proc p
--   join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public'
--     and p.proname in ('record_monitoring_history',
--                       'record_monitoring_snapshot');
-- then patch the INSERT in place (same technique as the
-- INA228 -> INA226 rename migration) to include
-- ac_voltage / ac_current in both the column list and values.
-- ============================================================

notify pgrst, 'reload schema';

commit;

begin;

alter table public.monitoring
  drop constraint if exists monitoring_ina228_load_battery_status_check;

update public.monitoring
set "INA228 Load Battery status" = 'Pass-Through'
where "INA228 Load Battery status" = 'Cycle';

alter table public.monitoring
  add constraint monitoring_ina228_load_battery_status_check
  check (
    (
      "INA228 Load Battery status" is null
      or "INA228 Load Battery status" = any (
        array[
          'Charging'::text,
          'Discharging'::text,
          'Pass-Through'::text,
          'Idle'::text,
          'Reading Error'::text
        ]
      )
    )
  );

commit;

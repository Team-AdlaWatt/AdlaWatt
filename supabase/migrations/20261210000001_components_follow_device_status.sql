begin;

-- ============================================================
-- COMPONENTS: ACTIVE REQUIRES AN ONLINE DEVICE
-- ============================================================

create or replace function public.components_require_device_online()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if NEW.status then
    if not exists (
      select 1
      from public.monitoring as m
      where m.user_id = NEW.user_id
        and m."ESP32 Status" = 'Online'
    ) then
      NEW.status := false;
    end if;
  end if;

  return NEW;
end;
$function$;

drop trigger if exists trg_components_require_device_online
  on public.components;

create trigger trg_components_require_device_online
before insert or update of status
on public.components
for each row
execute function public.components_require_device_online();


-- ============================================================
-- MONITORING: DEVICE NOT ONLINE => ALL COMPONENTS INACTIVE
-- ============================================================

create or replace function public.clear_components_when_device_offline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if NEW."ESP32 Status" is distinct from 'Online' then
    update public.components as c
       set status = false
     where c.user_id = NEW.user_id
       and c.status;
  end if;

  return NEW;
end;
$function$;

drop trigger if exists trg_clear_components_when_device_offline
  on public.monitoring;

create trigger trg_clear_components_when_device_offline
after insert or update of "ESP32 Status"
on public.monitoring
for each row
execute function public.clear_components_when_device_offline();


-- Trigger functions are not intended as client-facing RPCs.
revoke all on function public.components_require_device_online()
  from public, anon, authenticated;
revoke all on function public.clear_components_when_device_offline()
  from public, anon, authenticated;


-- Correct existing stale rows for users whose device is not Online.
-- Components already marked active while Online cannot be distinguished
-- as stale versus recently reported by SQL alone.
update public.components as c
   set status = false
 where c.status
   and not exists (
     select 1
     from public.monitoring as m
     where m.user_id = c.user_id
       and m."ESP32 Status" = 'Online'
   );

notify pgrst, 'reload schema';

commit;

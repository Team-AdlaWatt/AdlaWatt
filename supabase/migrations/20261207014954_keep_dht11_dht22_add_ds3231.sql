begin;

-- DHT11 + DHT22 are individual components, not aliases/typos.
-- DS3231 RTC is an additional component. Additive + rerunnable.
-- Never remove/fold one same-name component into another.
insert into public.components (user_id, component_name, status)
select
  u.id,
  x.component_name,
  false
from public.users u
cross join (
  values
    ('DHT11'),
    ('DHT22'),
    ('DS3231 RTC')
) as x(component_name)
on conflict (user_id, component_name) do nothing;

commit;

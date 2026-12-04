begin;

-- Exact watts only. No appliance wattage min/max range.
alter table public.electronics
    add column if not exists watts numeric(6,2);

-- Preserve current data, preferring previous max for safe capacity.
update public.electronics
set watts = coalesce(wattage_max, wattage_min, watts, 1)
where watts is null or watts <= 0;

-- Canonical catalog exact watts (previous conservative maxima).
update public.electronics
set watts = case catalog_key
    when 'catalog:general:led-light-bulb' then 18
    when 'catalog:general:stand-fan' then 75
    when 'catalog:general:exhaust-fan' then 45
    when 'catalog:general:wifi-router' then 20
    when 'catalog:general:smartphone-fast-charger' then 33
    when 'catalog:general:rechargeable-emergency-light' then 15
    when 'catalog:living:led-smart-tv' then 80
    when 'catalog:living:digital-tv-set-top-box' then 15
    when 'catalog:living:portable-bluetooth-speaker' then 20
    when 'catalog:living:desk-fan' then 45
    when 'catalog:living:mini-led-projector' then 80
    when 'catalog:bedroom:clip-fan' then 40
    when 'catalog:bedroom:rechargeable-handheld-fan' then 10
    when 'catalog:bedroom:tablet-charger' then 30
    when 'catalog:bedroom:led-night-light' then 5
    when 'catalog:bedroom:electric-mosquito-swatter' then 5
    when 'catalog:kitchen:small-inverter-refrigerator' then 120
    when 'catalog:kitchen:small-rice-cooker' then 500
    when 'catalog:kitchen:mini-electric-multi-cooker' then 700
    when 'catalog:kitchen:basic-kitchen-blender' then 500
    when 'catalog:kitchen:tabletop-cold-water-dispenser' then 100
    when 'catalog:kitchen:rechargeable-water-dispenser-pump' then 5
    when 'catalog:work:laptop-charger' then 65
    when 'catalog:work:led-study-desk-lamp' then 12
    when 'catalog:work:basic-inkjet-printer' then 30
    when 'catalog:work:power-bank-charger' then 30
    when 'catalog:work:wireless-earbuds-charging-case' then 5
    when 'catalog:bath:twin-tub-washing-machine' then 400
    when 'catalog:bath:rechargeable-hair-clipper' then 10
    else watts
end
where type = 'given';

update public.electronics set watts = 1 where watts is null or watts <= 0;

alter table public.electronics
    drop constraint if exists appliances_wattage_limit;
alter table public.electronics
    drop constraint if exists appliances_wattage_range_check;
alter table public.electronics
    drop constraint if exists electronics_wattage_limit;
alter table public.electronics
    drop constraint if exists electronics_wattage_range_check;

alter table public.electronics
    drop column if exists wattage_min;
alter table public.electronics
    drop column if exists wattage_max;
alter table public.electronics
    drop column if exists wattage;

alter table public.electronics
    alter column watts set not null;

alter table public.electronics
    drop constraint if exists electronics_watts_check;
alter table public.electronics
    add constraint electronics_watts_check
    check (watts > 0 and watts <= 720);

-- Exact-wattage selection. No wattMin/wattMax or DB wattage_min/max.
create or replace function
public.save_electronics_selection(
    p_catalog jsonb,
    p_custom_selected uuid[] default '{}'::uuid[]
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare

    uid uuid := (select auth.uid());

    selected_ids uuid[] :=
        coalesce(p_custom_selected, '{}'::uuid[]);

    pick_count integer;

begin

    if uid is null then
        raise exception 'Not authenticated.';
    end if;

    if p_catalog is null
       or jsonb_typeof(p_catalog) <> 'array'
    then
        raise exception 'p_catalog must be a JSON array.';
    end if;

    if jsonb_array_length(p_catalog) > 200 then
        raise exception 'p_catalog is too large.';
    end if;

    delete from public.electronics a
    where a.user_id = uid
      and a.type = 'given'
      and not exists (
          select 1
          from jsonb_array_elements(p_catalog) i
          where i->>'key' = a.catalog_key
      );

    insert into public.electronics (
        user_id,
        electronics_name,
        type,
        catalog_key,
        watts,
        selection
    )
    select distinct on (p.item_key)
        uid,
        p.item_name,
        'given',
        p.item_key,
        p.watts,
        true
    from (
        select
            i->>'key' as item_key,
            btrim(i->>'name') as item_name,
            case
                when (i->>'watts') ~ '^[0-9]+(\.[0-9]+)?$'
                then (i->>'watts')::numeric
            end as watts
        from jsonb_array_elements(p_catalog) i
    ) p
    where p.item_key like 'catalog:%'
      and char_length(coalesce(p.item_name, '')) between 1 and 120
      and p.watts > 0
      and p.watts <= 720
    order by p.item_key
    on conflict (user_id, catalog_key)
    do update set
        selection = true,
        watts = excluded.watts;

    update public.electronics a
    set selection = (a.app_id = any(selected_ids))
    where a.user_id = uid
      and a.type = 'custom'
      and a.selection is distinct from
          (a.app_id = any(selected_ids));

    select count(*)
    into pick_count
    from public.electronics a
    where a.user_id = uid
      and (a.type = 'given' or a.selection);

    return pick_count;

end;
$$;

revoke execute
on function public.save_electronics_selection(jsonb, uuid[])
from public, anon;

grant execute
on function public.save_electronics_selection(jsonb, uuid[])
to authenticated, service_role;

commit;

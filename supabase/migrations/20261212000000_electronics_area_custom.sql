-- ============================================================
-- ELECTRONICS AREA -> "Custom"
--
-- Area is no longer user-entered anywhere in the app. Custom
-- electronics are simply "Custom"; catalog ('given') rows keep
-- their catalog area label (resolved from code in the app).
--
-- Safe to run after the matching app build ships: the app already
-- writes 'Custom' explicitly, so it does not depend on this
-- default. Running it first is also fine.
-- ============================================================

begin;

alter table public.electronics
  alter column area set default 'Custom';

-- Normalize existing custom rows that still carry a free-text
-- room/area ("Kitchen", "Work", ...). Catalog rows are untouched.
update public.electronics
   set area = 'Custom'
 where type = 'custom'
   and coalesce(area, '') <> 'Custom';

commit;

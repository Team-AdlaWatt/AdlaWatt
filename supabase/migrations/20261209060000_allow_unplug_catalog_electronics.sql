-- ============================================================
-- ALLOW UNPLUGGING CATALOG ELECTRONICS
-- ============================================================
-- `handleUnplug` persists an unplug as `selection = false`
-- on the user's own row, for both custom and catalog
-- (`type = 'given'`) electronics.
--
-- The previous UPDATE policy only matched `type = 'custom'`,
-- so catalog unplugs were silently dropped by RLS and the
-- item reappeared on the next `fetchSelectedElectronics()`.
--
-- This additive policy lets a user update their own catalog
-- rows without removing the existing custom-row policy.
-- ============================================================

begin;

drop policy if exists "Users can unplug own catalog electronics"
on public.electronics;

create policy "Users can unplug own catalog electronics"
on public.electronics
for update
to authenticated
using (
    type = 'given'
    and user_id = (select auth.uid())
)
with check (
    type = 'given'
    and user_id = (select auth.uid())
);

commit;

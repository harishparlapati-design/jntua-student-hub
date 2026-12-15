create table if not exists public.official_result_sync_state (
  id smallint primary key check (id = 1),
  last_synced_at timestamptz,
  last_notice_count integer not null default 0 check (last_notice_count >= 0)
);
alter table public.official_result_sync_state enable row level security;
revoke all on public.official_result_sync_state from anon, authenticated;
grant all on public.official_result_sync_state to service_role;
drop policy if exists "Public can add validated official result notices" on public.official_result_notices;
revoke insert, update, delete on public.official_result_notices from anon, authenticated;

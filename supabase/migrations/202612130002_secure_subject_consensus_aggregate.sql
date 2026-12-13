drop view if exists public.academic_subject_community_consensus;
create table public.academic_subject_community_consensus (
  subject_id uuid primary key references public.academic_subjects(id) on delete cascade,
  submission_count integer not null default 0 check (submission_count >= 0),
  average_credits numeric(5,2),
  top_subject_name text,
  top_name_votes integer not null default 0 check (top_name_votes >= 0),
  consensus_ready boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.academic_subject_community_consensus enable row level security;
create policy "Community subject consensus is publicly readable"
on public.academic_subject_community_consensus for select to anon, authenticated using (true);
revoke all on public.academic_subject_community_consensus from public;
revoke insert, update, delete on public.academic_subject_community_consensus from anon, authenticated;
grant select on public.academic_subject_community_consensus to anon, authenticated;
drop index if exists public.academic_subject_suggestions_subject_idx;
create index if not exists academic_subject_suggestions_user_idx on public.academic_subject_suggestions(user_id);
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create or replace function private.refresh_subject_consensus_for(p_subject_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_count integer; v_average numeric(5,2); v_name text; v_name_votes integer;
begin
  select count(distinct s.user_id)::integer, avg(s.suggested_credits)::numeric(5,2)
    into v_count, v_average
  from public.academic_subject_suggestions s where s.subject_id = p_subject_id;
  if coalesce(v_count, 0) = 0 then
    delete from public.academic_subject_community_consensus where subject_id = p_subject_id;
    return;
  end if;
  select s.suggested_subject_name, count(distinct s.user_id)::integer
    into v_name, v_name_votes
  from public.academic_subject_suggestions s where s.subject_id = p_subject_id
  group by s.suggested_subject_name
  order by count(distinct s.user_id) desc, s.suggested_subject_name asc limit 1;
  insert into public.academic_subject_community_consensus
    (subject_id, submission_count, average_credits, top_subject_name, top_name_votes, consensus_ready, updated_at)
  values (p_subject_id, v_count,
    case when v_count >= 3 then v_average else null end,
    case when v_count >= 3 and coalesce(v_name_votes,0) >= 3 then v_name else null end,
    case when v_count >= 3 then coalesce(v_name_votes,0) else 0 end,
    (v_count >= 3), now())
  on conflict (subject_id) do update set
    submission_count=excluded.submission_count, average_credits=excluded.average_credits,
    top_subject_name=excluded.top_subject_name, top_name_votes=excluded.top_name_votes,
    consensus_ready=excluded.consensus_ready, updated_at=excluded.updated_at;
end;
$$;
create or replace function private.on_subject_suggestion_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.refresh_subject_consensus_for(old.subject_id); return old;
  elsif tg_op = 'UPDATE' then
    if old.subject_id is distinct from new.subject_id then perform private.refresh_subject_consensus_for(old.subject_id); end if;
    perform private.refresh_subject_consensus_for(new.subject_id); return new;
  else
    perform private.refresh_subject_consensus_for(new.subject_id); return new;
  end if;
end;
$$;
revoke all on function private.refresh_subject_consensus_for(uuid) from public, anon, authenticated;
revoke all on function private.on_subject_suggestion_changed() from public, anon, authenticated;
drop trigger if exists academic_subject_suggestions_refresh_consensus on public.academic_subject_suggestions;
create trigger academic_subject_suggestions_refresh_consensus
after insert or update or delete on public.academic_subject_suggestions
for each row execute function private.on_subject_suggestion_changed();
insert into public.academic_subject_community_consensus
  (subject_id, submission_count, average_credits, top_subject_name, top_name_votes, consensus_ready, updated_at)
select c.subject_id, c.submission_count,
  case when c.submission_count >= 3 then c.average_credits else null end,
  case when c.submission_count >= 3 and n.name_votes >= 3 then n.suggested_subject_name else null end,
  case when c.submission_count >= 3 then coalesce(n.name_votes,0) else 0 end,
  (c.submission_count >= 3), now()
from (
  select subject_id, count(distinct user_id)::integer as submission_count,
    avg(suggested_credits)::numeric(5,2) as average_credits
  from public.academic_subject_suggestions group by subject_id
) c
left join lateral (
  select suggested_subject_name, count(distinct user_id)::integer as name_votes
  from public.academic_subject_suggestions where subject_id=c.subject_id
  group by suggested_subject_name order by count(distinct user_id) desc, suggested_subject_name asc limit 1
) n on true
on conflict (subject_id) do update set submission_count=excluded.submission_count,
  average_credits=excluded.average_credits, top_subject_name=excluded.top_subject_name,
  top_name_votes=excluded.top_name_votes, consensus_ready=excluded.consensus_ready, updated_at=excluded.updated_at;

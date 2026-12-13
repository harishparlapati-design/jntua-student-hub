create table if not exists public.academic_subject_suggestions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.academic_subjects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  suggested_subject_name text not null check (char_length(btrim(suggested_subject_name)) between 2 and 180),
  suggested_credits numeric(5,2) not null check (suggested_credits > 0 and suggested_credits <= 30 and suggested_credits * 2 = trunc(suggested_credits * 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_subject_suggestions_one_per_user unique (subject_id, user_id)
);
alter table public.academic_subject_suggestions enable row level security;
create policy "Google users read own subject suggestions" on public.academic_subject_suggestions for select to authenticated using (is_google_authenticated() and user_id = (select auth.uid()));
create policy "Google users submit own subject suggestions" on public.academic_subject_suggestions for insert to authenticated with check (is_google_authenticated() and user_id = (select auth.uid()));
create policy "Google users update own subject suggestions" on public.academic_subject_suggestions for update to authenticated using (is_google_authenticated() and user_id = (select auth.uid())) with check (is_google_authenticated() and user_id = (select auth.uid()));
create index if not exists academic_subject_suggestions_subject_idx on public.academic_subject_suggestions(subject_id);
revoke all on public.academic_subject_suggestions from anon;
grant select, insert, update on public.academic_subject_suggestions to authenticated;
create or replace view public.academic_subject_community_consensus with (security_barrier = true) as
with credits as (
 select subject_id, count(distinct user_id)::integer as submission_count, avg(suggested_credits)::numeric(5,2) as average_credits
 from public.academic_subject_suggestions group by subject_id
), names as (
 select subject_id, suggested_subject_name, count(distinct user_id)::integer as name_votes,
 row_number() over (partition by subject_id order by count(distinct user_id) desc, suggested_subject_name asc) as position
 from public.academic_subject_suggestions group by subject_id, suggested_subject_name
)
select c.subject_id,c.submission_count,
 case when c.submission_count >= 3 then c.average_credits else null end as average_credits,
 case when c.submission_count >= 3 and n.name_votes >= 3 then n.suggested_subject_name else null end as top_subject_name,
 case when c.submission_count >= 3 then coalesce(n.name_votes,0) else 0 end as top_name_votes,
 (c.submission_count >= 3) as consensus_ready
from credits c left join names n on n.subject_id=c.subject_id and n.position=1;
revoke all on public.academic_subject_community_consensus from public;
grant select on public.academic_subject_community_consensus to anon, authenticated;

-- Security hardening applied to the live JNTUA Student Hub Supabase project.
-- Public question-paper reads remain enabled. Uploads require a signed-in user.
drop policy if exists "Anyone can upload question paper files" on storage.objects;
drop policy if exists "Anyone can submit question paper metadata" on public.question_papers;
revoke insert on public.question_papers from anon;
revoke insert on storage.objects from anon;
update storage.buckets
set public = true,
    file_size_limit = 52428800,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp']
where id = 'question-papers';

-- Internal catalogue admin check: invoker rights + own-row RLS, not a public definer RPC.
create or replace function public.is_academic_catalogue_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select exists (
    select 1 from public.academic_catalogue_admins a
    where a.user_id = (select auth.uid())
  );
$function$;
revoke execute on function public.is_academic_catalogue_admin() from public, anon;
grant execute on function public.is_academic_catalogue_admin() to authenticated, service_role;

-- DDL event trigger is internal and not a client-callable RPC.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- Paper administrators can read only their own membership row. Membership
-- management remains service-role controlled.
drop policy if exists "Paper admins can read their own membership" on public.paper_admins;
create policy "Paper admins can read their own membership"
on public.paper_admins for select to authenticated
using ((select auth.uid()) = user_id);


-- Cover foreign-key joins used by regulation attribution and personal overrides.
create index if not exists idx_academic_regulations_submitted_by
  on public.academic_regulations(submitted_by);
create index if not exists idx_academic_subject_credit_overrides_subject_id
  on public.academic_subject_credit_overrides(subject_id);

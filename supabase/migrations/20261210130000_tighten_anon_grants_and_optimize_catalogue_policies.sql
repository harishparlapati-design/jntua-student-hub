-- Tighten anonymous SQL grants and remove overlapping catalogue-admin RLS policies.
-- Anonymous visitors retain read-only access to public catalogue and published papers.
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon;
revoke select on table
  public.academic_catalogue_admins,
  public.academic_subject_credit_overrides,
  public.paper_admins,
  public.student_academic_records
from anon;

-- Keep anonymous reads only where the app intentionally publishes data.
grant select on table
  public.academic_branches,
  public.academic_colleges,
  public.academic_regulations,
  public.academic_semesters,
  public.academic_subjects,
  public.question_papers
to anon;

-- Storage upload authorization is enforced by the authenticated UID-folder RLS policy.
revoke insert, update, delete, truncate, references, trigger
  on table storage.objects from anon;

-- Catalogue SELECT policies already publish these tables. Admin write policies
-- are split by action to avoid permissive ALL policies overlapping public SELECT.
drop policy if exists "catalogue admins manage academic_branches" on public.academic_branches;
create policy "catalogue admins insert academic_branches"
on public.academic_branches for insert to authenticated
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins update academic_branches"
on public.academic_branches for update to authenticated
using (public.is_academic_catalogue_admin())
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins delete academic_branches"
on public.academic_branches for delete to authenticated
using (public.is_academic_catalogue_admin());

drop policy if exists "catalogue admins manage academic_colleges" on public.academic_colleges;
create policy "catalogue admins insert academic_colleges"
on public.academic_colleges for insert to authenticated
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins update academic_colleges"
on public.academic_colleges for update to authenticated
using (public.is_academic_catalogue_admin())
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins delete academic_colleges"
on public.academic_colleges for delete to authenticated
using (public.is_academic_catalogue_admin());

drop policy if exists "catalogue admins manage academic_semesters" on public.academic_semesters;
create policy "catalogue admins insert academic_semesters"
on public.academic_semesters for insert to authenticated
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins update academic_semesters"
on public.academic_semesters for update to authenticated
using (public.is_academic_catalogue_admin())
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins delete academic_semesters"
on public.academic_semesters for delete to authenticated
using (public.is_academic_catalogue_admin());

drop policy if exists "catalogue admins manage academic_regulations" on public.academic_regulations;
drop policy if exists "signed_in_users_publish_jntuacep_regulations" on public.academic_regulations;
create policy "authorized users publish academic_regulations"
on public.academic_regulations for insert to authenticated
with check (
  public.is_academic_catalogue_admin()
  or (
    submitted_by = (select auth.uid())
    and college_id = (
      select c.id from public.academic_colleges c
      where c.college_code = 'JNTUACEP' and c.is_active = true
      limit 1
    )
  )
);
create policy "catalogue admins update academic_regulations"
on public.academic_regulations for update to authenticated
using (public.is_academic_catalogue_admin())
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins delete academic_regulations"
on public.academic_regulations for delete to authenticated
using (public.is_academic_catalogue_admin());

drop policy if exists "catalogue admins manage academic_subjects" on public.academic_subjects;
drop policy if exists "authors_add_subjects_to_own_regulations" on public.academic_subjects;
create policy "authorized users add academic_subjects"
on public.academic_subjects for insert to authenticated
with check (
  public.is_academic_catalogue_admin()
  or exists (
    select 1 from public.academic_regulations r
    where r.id = academic_subjects.regulation_id
      and r.submitted_by = (select auth.uid())
      and r.college_id = (
        select c.id from public.academic_colleges c
        where c.college_code = 'JNTUACEP' and c.is_active = true
        limit 1
      )
  )
);
create policy "catalogue admins update academic_subjects"
on public.academic_subjects for update to authenticated
using (public.is_academic_catalogue_admin())
with check (public.is_academic_catalogue_admin());
create policy "catalogue admins delete academic_subjects"
on public.academic_subjects for delete to authenticated
using (public.is_academic_catalogue_admin());

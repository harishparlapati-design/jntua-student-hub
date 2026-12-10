-- Enforce the product's Google-only identity rule at the database boundary.
create or replace function public.is_google_authenticated()
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select auth.uid() is not null
     and (
       coalesce((auth.jwt()->'app_metadata'->'providers') ? 'google', false)
       or auth.jwt()->'app_metadata'->>'provider' = 'google'
     );
$function$;
revoke execute on function public.is_google_authenticated() from public, anon;
grant execute on function public.is_google_authenticated() to authenticated, service_role;

create or replace function public.is_academic_catalogue_admin()
returns boolean
language sql stable security invoker set search_path=public
as $function$
  select public.is_google_authenticated()
     and exists(select 1 from public.academic_catalogue_admins a where a.user_id=(select auth.uid()));
$function$;
revoke execute on function public.is_academic_catalogue_admin() from public, anon;
grant execute on function public.is_academic_catalogue_admin() to authenticated, service_role;

drop policy if exists "Students can insert their own academic records" on public.student_academic_records;
create policy "Google students can insert their own academic records" on public.student_academic_records
for insert to authenticated with check(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Students can read their own academic records" on public.student_academic_records;
create policy "Google students can read their own academic records" on public.student_academic_records
for select to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Students can update their own academic records" on public.student_academic_records;
create policy "Google students can update their own academic records" on public.student_academic_records
for update to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()))
with check(public.is_google_authenticated() and user_id=(select auth.uid()));

drop policy if exists "Users create their own subject credit overrides" on public.academic_subject_credit_overrides;
create policy "Google users create their own subject credit overrides" on public.academic_subject_credit_overrides
for insert to authenticated with check(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Users read their own subject credit overrides" on public.academic_subject_credit_overrides;
create policy "Google users read their own subject credit overrides" on public.academic_subject_credit_overrides
for select to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Users update their own subject credit overrides" on public.academic_subject_credit_overrides;
create policy "Google users update their own subject credit overrides" on public.academic_subject_credit_overrides
for update to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()))
with check(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Users delete their own subject credit overrides" on public.academic_subject_credit_overrides;
create policy "Google users delete their own subject credit overrides" on public.academic_subject_credit_overrides
for delete to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()));

drop policy if exists "catalogue admins can read own admin row" on public.academic_catalogue_admins;
create policy "Google catalogue admins can read own admin row" on public.academic_catalogue_admins
for select to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()));
drop policy if exists "Paper admins can read their own membership" on public.paper_admins;
create policy "Google paper admins can read their own membership" on public.paper_admins
for select to authenticated using(public.is_google_authenticated() and user_id=(select auth.uid()));

drop policy if exists "Students can upload question papers" on public.question_papers;
create policy "Google students can upload question papers" on public.question_papers
for insert to authenticated with check(
  public.is_google_authenticated()
  and uploaded_by=(select auth.uid())
  and split_part(file_path,'/',1)=(select auth.uid())::text
  and btrim(file_name)<>'' and btrim(subject_name)<>''
  and (
    (file_type='application/pdf' and lower(storage.extension(file_path))='pdf')
    or (file_type='image/jpeg' and lower(storage.extension(file_path)) in ('jpg','jpeg'))
    or (file_type='image/png' and lower(storage.extension(file_path))='png')
    or (file_type='image/webp' and lower(storage.extension(file_path))='webp')
  )
);
drop policy if exists "Admins can delete question papers" on public.question_papers;
create policy "Google paper admins can delete question papers" on public.question_papers
for delete to authenticated using(
  public.is_google_authenticated()
  and exists(select 1 from public.paper_admins p where p.user_id=(select auth.uid()))
);

drop policy if exists "Students can upload question paper files" on storage.objects;
create policy "Google students can upload question paper files" on storage.objects
for insert to authenticated with check(
  public.is_google_authenticated()
  and bucket_id='question-papers'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and lower(storage.extension(name)) in ('pdf','jpg','jpeg','png','webp')
);
drop policy if exists "Admins can delete question paper files" on storage.objects;
create policy "Google paper admins can delete question paper files" on storage.objects
for delete to authenticated using(
  bucket_id='question-papers' and public.is_google_authenticated()
  and exists(select 1 from public.paper_admins p where p.user_id=(select auth.uid()))
);

drop policy if exists "authorized users publish academic_regulations" on public.academic_regulations;
create policy "Google users publish academic_regulations" on public.academic_regulations
for insert to authenticated with check(
  public.is_academic_catalogue_admin()
  or (
    public.is_google_authenticated()
    and submitted_by=(select auth.uid())
    and college_id=(select c.id from public.academic_colleges c where c.college_code='JNTUACEP' and c.is_active=true limit 1)
  )
);
drop policy if exists "authorized users add academic_subjects" on public.academic_subjects;
create policy "Google users add academic_subjects" on public.academic_subjects
for insert to authenticated with check(
  public.is_academic_catalogue_admin()
  or (
    public.is_google_authenticated()
    and exists(
      select 1 from public.academic_regulations r
      where r.id=academic_subjects.regulation_id
        and r.submitted_by=(select auth.uid())
        and r.college_id=(select c.id from public.academic_colleges c where c.college_code='JNTUACEP' and c.is_active=true limit 1)
    )
  )
);

-- Atomic publisher must reject non-Google sessions before any data write.
create or replace function public.publish_jntuacep_regulation(
  p_regulation jsonb,p_subjects jsonb
)
returns uuid language plpgsql security invoker set search_path=public
as $function$
declare
  v_user uuid:=auth.uid(); v_college uuid; v_regulation_id uuid;
  v_code text; v_name text; v_year integer; v_label text;
  v_item jsonb; v_branch uuid; v_semester uuid; v_subject_name text;
  v_subject_type text; v_credits numeric;
begin
  if not public.is_google_authenticated() then
    raise exception 'Sign in with Google before publishing.' using errcode='42501';
  end if;
  if jsonb_typeof(p_regulation)<>'object' or jsonb_typeof(p_subjects)<>'array'
     or jsonb_array_length(p_subjects)<1 or jsonb_array_length(p_subjects)>500 then
    raise exception 'Provide regulation details and between 1 and 500 subject rows.';
  end if;
  select c.id into v_college from public.academic_colleges c where c.college_code='JNTUACEP' and c.is_active=true limit 1;
  if v_college is null or nullif(p_regulation->>'college_id','') is null or (p_regulation->>'college_id')::uuid<>v_college then
    raise exception 'Only the active JNTUACEP college catalogue can be published.';
  end if;
  v_code:=upper(btrim(coalesce(p_regulation->>'regulation_code','')));
  v_name:=btrim(coalesce(p_regulation->>'regulation_name',v_code));
  v_year:=nullif(p_regulation->>'start_year','')::integer;
  if v_code !~ '^R[0-9]{2,4}$' then raise exception 'Enter a valid regulation code such as R20 or R23.'; end if;
  if v_name='' or length(v_name)>120 then raise exception 'Regulation name must contain 1 to 120 characters.'; end if;
  if v_year is null or v_year<2000 or v_year>2100 then raise exception 'Enter a valid starting year.'; end if;
  if exists(select 1 from public.academic_regulations r where r.college_id=v_college and upper(r.regulation_code)=v_code) then
    raise exception 'This regulation already exists. It cannot be replaced by a duplicate publish.';
  end if;
  if exists(select 1 from jsonb_array_elements(p_subjects) x(value)
            group by value->>'branch_id',value->>'semester_id',lower(btrim(coalesce(value->>'subject_name','')))
            having count(*)>1) then
    raise exception 'Duplicate subject names found in the same branch and semester.';
  end if;
  for v_item in select value from jsonb_array_elements(p_subjects) as x(value)
  loop
    v_branch:=nullif(v_item->>'branch_id','')::uuid;
    v_semester:=nullif(v_item->>'semester_id','')::uuid;
    v_subject_name:=btrim(coalesce(v_item->>'subject_name',''));
    v_credits:=nullif(v_item->>'credits','')::numeric;
    v_subject_type:=coalesce(nullif(btrim(v_item->>'subject_type'),''),'Theory');
    if v_branch is null or not exists(select 1 from public.academic_branches b where b.id=v_branch and b.is_active=true and upper(b.branch_code) in ('CE','EEE','ECE','ME','CSE')) then
      raise exception 'A subject row contains an invalid JNTUACEP branch.';
    end if;
    if v_semester is null or not exists(select 1 from public.academic_semesters s where s.id=v_semester and s.is_active=true) then
      raise exception 'A subject row contains an invalid semester.';
    end if;
    if v_subject_name='' or length(v_subject_name)>160 then raise exception 'Every subject must have a name between 1 and 160 characters.'; end if;
    if v_credits is null or v_credits<0.5 or v_credits>30 or mod(v_credits,0.5)<>0 then
      raise exception 'Credits must be from 0.5 to 30 in 0.5 increments.';
    end if;
    if v_subject_type not in ('Theory','Lab','Project','Elective','Skill','Activity','Internship') then
      raise exception 'Unsupported subject type: %',v_subject_type;
    end if;
  end loop;
  v_label:=coalesce(nullif(btrim(auth.jwt()->'user_metadata'->>'full_name'),''),nullif(btrim(auth.jwt()->'user_metadata'->>'name'),''),nullif(btrim(auth.jwt()->>'email'),''),nullif(btrim(p_regulation->>'submitted_by_label'),''),'Signed-in student');
  insert into public.academic_regulations(college_id,university_name,regulation_code,regulation_name,start_year,submitted_by,submitted_by_label,is_active)
  values(v_college,'JNTUA',v_code,v_name,v_year,v_user,v_label,true) returning id into v_regulation_id;
  insert into public.academic_subjects(regulation_id,branch_id,semester_id,subject_code,subject_name,credits,subject_type,is_active)
  select v_regulation_id,(value->>'branch_id')::uuid,(value->>'semester_id')::uuid,null,btrim(value->>'subject_name'),(value->>'credits')::numeric,coalesce(nullif(btrim(value->>'subject_type'),''),'Theory'),true
  from jsonb_array_elements(p_subjects) as x(value);
  return v_regulation_id;
end;
$function$;
revoke execute on function public.publish_jntuacep_regulation(jsonb,jsonb) from public,anon;
grant execute on function public.publish_jntuacep_regulation(jsonb,jsonb) to authenticated,service_role;

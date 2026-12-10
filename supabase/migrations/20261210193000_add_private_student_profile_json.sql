-- Keep student profile fields in the same owner-protected record as academic history.
alter table public.student_academic_records
  add column if not exists student_profile jsonb not null default '{}'::jsonb;

alter table public.student_academic_records
  add constraint student_academic_records_profile_object
  check (jsonb_typeof(student_profile) = 'object') not valid;

alter table public.student_academic_records
  validate constraint student_academic_records_profile_object;

-- The existing Google-only, auth.uid()-scoped RLS policies remain the access boundary.
grant select, insert, update on table public.student_academic_records to authenticated;

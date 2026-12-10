-- Harden question-paper uploads and keep public read access.
-- Every upload must be authenticated and stored beneath that user's UID.
drop policy if exists "Anyone can upload question paper files" on storage.objects;
drop policy if exists "Students can upload question paper files" on storage.objects;
create policy "Students can upload question paper files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'question-papers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and lower(storage.extension(name)) in ('pdf','jpg','jpeg','png','webp')
);

-- Metadata must refer to the uploader's own folder and an allowed file type.
drop policy if exists "Anyone can submit question paper metadata" on public.question_papers;
drop policy if exists "Students can upload question papers" on public.question_papers;
create policy "Students can upload question papers"
on public.question_papers
for insert
to authenticated
with check (
  uploaded_by = (select auth.uid())
  and split_part(file_path, '/', 1) = (select auth.uid())::text
  and btrim(file_name) <> ''
  and btrim(subject_name) <> ''
  and (
    (file_type = 'application/pdf' and lower(storage.extension(file_path)) = 'pdf')
    or (file_type = 'image/jpeg' and lower(storage.extension(file_path)) in ('jpg','jpeg'))
    or (file_type = 'image/png' and lower(storage.extension(file_path)) = 'png')
    or (file_type = 'image/webp' and lower(storage.extension(file_path)) = 'webp')
  )
);

-- Remove inherited anonymous insert grants, while retaining authenticated uploads.
revoke insert on table public.question_papers from public, anon;
grant select on table public.question_papers to anon, authenticated;
grant insert on table public.question_papers to authenticated, service_role;

revoke insert on table storage.objects from public, anon;
grant insert on table storage.objects to authenticated, service_role;

-- Keep the paper bucket public for viewing, but restrict upload MIME types and size.
update storage.buckets
set public = true,
    file_size_limit = 52428800,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp']
where id = 'question-papers';

alter table public.official_result_notices
  drop constraint if exists official_result_notices_result_url_key;
create unique index if not exists official_result_notices_url_semester_uidx
  on public.official_result_notices (result_url, semester_code);

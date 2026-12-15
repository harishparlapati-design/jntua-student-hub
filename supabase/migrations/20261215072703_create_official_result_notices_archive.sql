create table if not exists public.official_result_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 12 and 300),
  regulation_code text not null check (regulation_code in ('R13','R15','R17','R19','R20','R21','R23','R25','Other')),
  semester_code text not null check (semester_code in ('1-1','1-2','2-1','2-2','3-1','3-2','4-1','4-2','All')),
  result_url text not null unique check (
    result_url ~ '^https://(www\.)?jntuacep\.ac\.in/results/get-results/?\?rid=[A-Za-z0-9_-]+$'
  ),
  source_order integer not null default 0,
  source text not null default 'JNTUA College of Engineering official results portal',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists official_result_notices_filter_idx
  on public.official_result_notices (regulation_code, semester_code, source_order);
alter table public.official_result_notices enable row level security;
grant usage on schema public to anon, authenticated;
grant select, insert on public.official_result_notices to anon, authenticated;
drop policy if exists "Public can read official result notices" on public.official_result_notices;
create policy "Public can read official result notices"
  on public.official_result_notices for select to anon, authenticated
  using (true);
drop policy if exists "Public can add validated official result notices" on public.official_result_notices;
create policy "Public can add validated official result notices"
  on public.official_result_notices for insert to anon, authenticated
  with check (
    char_length(btrim(title)) between 12 and 300
    and regulation_code in ('R13','R15','R17','R19','R20','R21','R23','R25','Other')
    and semester_code in ('1-1','1-2','2-1','2-2','3-1','3-2','4-1','4-2','All')
    and result_url ~ '^https://(www\.)?jntuacep\.ac\.in/results/get-results/?\?rid=[A-Za-z0-9_-]+$'
  );

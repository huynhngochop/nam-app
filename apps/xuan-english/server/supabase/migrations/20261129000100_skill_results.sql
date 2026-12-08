-- Kết quả 4 kỹ năng IELTS (bài kiểm tra đầu vào hoặc điểm thi thật) và các bài viết đã chấm.

create table public.skill_results (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  source     text not null check (source in ('test', 'real_exam')),
  listening  numeric(2,1) check (listening between 0 and 9),
  reading    numeric(2,1) check (reading between 0 and 9),
  writing    numeric(2,1) check (writing between 0 and 9),
  speaking   numeric(2,1) check (speaking between 0 and 9),
  overall    numeric(2,1) check (overall between 0 and 9),
  created_at timestamptz not null default now()
);
create index skill_results_user_idx on public.skill_results (user_id, created_at desc);

-- Bài viết chỉ do Edge Function `assess` ghi (service role), người học đọc lại được bài của mình.
create table public.writing_attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  prompt     text not null,
  body       text not null check (length(body) <= 6000),
  scores     jsonb not null,
  created_at timestamptz not null default now()
);
create index writing_attempts_user_idx on public.writing_attempts (user_id, created_at desc);

alter table public.skill_results    enable row level security;
alter table public.writing_attempts enable row level security;

create policy read_own   on public.skill_results    for select to authenticated using (user_id = (select auth.uid()));
create policy insert_own on public.skill_results    for insert to authenticated with check (user_id = (select auth.uid()));
create policy read_own   on public.writing_attempts for select to authenticated using (user_id = (select auth.uid()));

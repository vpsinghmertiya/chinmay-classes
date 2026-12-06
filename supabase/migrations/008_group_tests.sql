-- Group class tests:
-- 1) allow a shared worksheet with student_id NULL (one paper for the whole class)
-- 2) store per-student marks for a class test
-- Non-destructive; safe to re-run.
alter table worksheets alter column student_id drop not null;

create table if not exists class_test_marks (
  id uuid primary key default gen_random_uuid(),
  worksheet_id uuid not null references worksheets(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  marks_obtained numeric not null check (marks_obtained >= 0),
  marks_total numeric not null check (marks_total > 0),
  created_at timestamptz not null default now(),
  unique (worksheet_id, student_id)
);
create index if not exists ctm_student_idx on class_test_marks(student_id);

alter table class_test_marks enable row level security;
drop policy if exists "teacher_all" on class_test_marks;
create policy "teacher_all" on class_test_marks for all to authenticated using (true) with check (true);

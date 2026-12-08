-- CHINMAY CLASSES: full schema. Teacher-only: every table is readable/writable only by authenticated users.
-- In Supabase: Authentication > Providers > Email > DISABLE "Allow new users to sign up", then create the teacher user manually.
create extension if not exists pgcrypto;

create table schools (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table classes (
  id smallint primary key,            -- ordering: 0 Nursery, 1 Prep, 2..11 = Class 1..10 (+1 offset)
  name text not null unique,
  sort_order smallint not null
);

create table subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  language text not null default 'English'
);

create table students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  class_id smallint not null references classes(id),
  school_id uuid references schools(id) on delete set null,
  joining_date date not null default current_date,
  learning_level text not null default 'Beginner' check (learning_level in ('Beginner','Developing','Proficient','Advanced')),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index students_class_idx on students(class_id);
create index students_school_idx on students(school_id);
create index students_name_idx on students(lower(name));

create table student_subjects (
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  primary key (student_id, subject_id)
);

create table topics (
  id uuid primary key default gen_random_uuid(),
  class_id smallint not null references classes(id),
  subject_id uuid not null references subjects(id),
  chapter text,
  name text not null,
  sequence integer not null default 0,
  learning_objective text,
  unique (class_id, subject_id, name)
);
create index topics_lookup_idx on topics(class_id, subject_id, sequence);

create table question_bank (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references topics(id) on delete cascade,
  question_type text not null,
  difficulty smallint not null default 1 check (difficulty between 1 and 5),
  language text not null default 'English',
  learning_objective text,
  content jsonb not null,
  answer jsonb,
  source text not null default 'teacher' check (source in ('teacher','ai')),
  approved boolean not null default true,
  created_at timestamptz not null default now()
);
create index qb_topic_idx on question_bank(topic_id, difficulty);

create table worksheets (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid not null references subjects(id),
  topic_id uuid references topics(id),
  kind text not null default 'daily' check (kind in ('daily','revision','weekly_test')),
  title text not null,
  worksheet_date date not null default current_date,
  pdf_path text,
  answer_key_path text,
  status text not null default 'assigned' check (status in ('draft','assigned','completed','checked')),
  created_at timestamptz not null default now()
);
create index worksheets_student_idx on worksheets(student_id, worksheet_date desc);

create table worksheet_questions (
  id uuid primary key default gen_random_uuid(),
  worksheet_id uuid not null references worksheets(id) on delete cascade,
  question_bank_id uuid references question_bank(id) on delete set null,
  position integer not null,
  content jsonb not null,
  answer jsonb,
  unique (worksheet_id, position)
);

create table daily_learning_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid not null references subjects(id),
  record_date date not null default current_date,
  topic_id uuid references topics(id),
  worksheet_id uuid references worksheets(id) on delete set null,
  status text not null default 'assigned' check (status in ('assigned','completed','checked','learned','needs_practice','not_learned')),
  questions_completed integer,
  questions_total integer,
  teacher_assessment text,
  next_topic_id uuid references topics(id),
  created_at timestamptz not null default now()
);
create index dlr_student_idx on daily_learning_records(student_id, subject_id, record_date desc);

create table student_topic_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  topic_id uuid not null references topics(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress','learned','needs_practice','not_learned')),
  attempts integer not null default 0,
  last_assessed date,
  updated_at timestamptz not null default now(),
  unique (student_id, topic_id)
);

create table weekly_tests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  status text not null default 'generated' check (status in ('generated','marked')),
  pdf_path text,
  answer_key_path text,
  created_at timestamptz not null default now(),
  unique (student_id, week_end)
);

create table test_results (
  id uuid primary key default gen_random_uuid(),
  weekly_test_id uuid not null references weekly_tests(id) on delete cascade,
  subject_id uuid not null references subjects(id),
  topic_id uuid references topics(id),
  marks_obtained numeric not null,
  marks_total numeric not null check (marks_total > 0),
  created_at timestamptz not null default now()
);
create index test_results_idx on test_results(weekly_test_id);

create table teacher_observations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid references subjects(id),
  observation text not null,
  created_at timestamptz not null default now()
);
create index obs_student_idx on teacher_observations(student_id, created_at desc);

-- Row Level Security: only signed-in teacher (authenticated). Anonymous users get nothing.
do $$
declare t text;
begin
  foreach t in array array['schools','classes','subjects','students','student_subjects','topics','question_bank','worksheets','worksheet_questions','daily_learning_records','student_topic_progress','weekly_tests','test_results','teacher_observations']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "teacher_all" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Reference data (not student data)
insert into classes (id, name, sort_order) values
 (0,'Nursery',0),(1,'Prep',1),(2,'Class 1',2),(3,'Class 2',3),(4,'Class 3',4),(5,'Class 4',5),
 (6,'Class 5',6),(7,'Class 6',7),(8,'Class 7',8),(9,'Class 8',9),(10,'Class 9',10),(11,'Class 10',11);
insert into subjects (name, language) values
 ('English','English'),('Mathematics','English'),('Mental Ability','English'),('Hindi','Hindi');

-- Private bucket for PDFs (used from Phase 4)
insert into storage.buckets (id, name, public) values ('pdfs','pdfs',false) on conflict do nothing;
create policy "teacher_pdfs" on storage.objects for all to authenticated
  using (bucket_id = 'pdfs') with check (bucket_id = 'pdfs');

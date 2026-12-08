-- Phase 7: attendance and monthly fees. RUN THIS BEFORE uploading the Phase 7 code.
alter table students add column if not exists monthly_fee numeric not null default 0 check (monthly_fee >= 0);

create table if not exists attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late')),
  created_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);
create index if not exists attendance_date_idx on attendance(attendance_date);

create table if not exists fee_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  fee_month date not null,                -- always the 1st of the month
  amount numeric not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'cash' check (method in ('cash','upi','other')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists fee_payments_idx on fee_payments(fee_month, student_id);

alter table attendance enable row level security;
alter table fee_payments enable row level security;
create policy "teacher_all" on attendance for all to authenticated using (true) with check (true);
create policy "teacher_all" on fee_payments for all to authenticated using (true) with check (true);

-- Reports: backup/export and expense tables

-- 1. Expenses table
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  amount numeric not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text not null default 'cash' check (payment_method in ('cash','upi','bank','other')),
  description text,
  created_at timestamptz not null default now()
);
create index if not exists expenses_date_idx on expenses(expense_date desc);
create index if not exists expenses_category_idx on expenses(category);

-- 2. Backup/export logs
create table if not exists export_logs (
  id uuid primary key default gen_random_uuid(),
  export_type text not null check (export_type in ('students','fees','attendance','tests','expenses','all')),
  format text not null check (format in ('json','csv','xlsx')),
  file_path text,
  record_count int not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists export_logs_date_idx on export_logs(created_at desc);

-- RLS
alter table expenses enable row level security;
alter table export_logs enable row level security;

drop policy if exists "teacher_all" on expenses;
create policy "teacher_all" on expenses for all to authenticated using (true) with check (true);
drop policy if exists "teacher_all" on export_logs;
create policy "teacher_all" on export_logs for all to authenticated using (true) with check (true);

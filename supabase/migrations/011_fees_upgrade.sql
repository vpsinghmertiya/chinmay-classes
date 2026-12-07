-- Fees Upgrade: Dues Ledger, Receipts, Reversals, Advance Payments
-- Phase 1: Core dues ledger with monthly_due table

-- 1. Monthly dues ledger (one row per student per month)
create table if not exists monthly_dues (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  due_month date not null,              -- always 1st of month (YYYY-MM-01)
  amount numeric not null check (amount >= 0),  -- amount due for this month
  status text not null default 'unpaid' check (status in ('paid','partial','unpaid','overdue','advance','not_due')),
  created_at timestamptz not null default now(),
  unique (student_id, due_month)
);
create index if not exists monthly_dues_student_idx on monthly_dues(student_id, due_month desc);

-- 2. Payment allocation log (tracks which payment went to which due)
create table if not exists payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references fee_payments(id) on delete cascade,
  monthly_due_id uuid not null references monthly_dues(id) on delete cascade,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists payment_allocations_payment_idx on payment_allocations(payment_id);
create index if not exists payment_allocations_due_idx on payment_allocations(monthly_due_id);

-- 3. Receipts table (stored receipts for re-printing)
create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references fee_payments(id) on delete cascade,
  receipt_number text not null unique,
  receipt_data jsonb not null,  -- snapshot of receipt data for re-printing
  generated_at timestamptz not null default now(),
  generated_by uuid references auth.users(id)
);
create index if not exists receipts_payment_idx on receipts(payment_id);

-- 4. Reversal audit log
create table if not exists payment_reversals (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references fee_payments(id) on delete cascade,
  original_amount numeric not null,
  reversal_amount numeric not null,
  reason text not null,
  reversed_by uuid references auth.users(id),
  reversed_at timestamptz not null default now(),
  allocations_reversed jsonb  -- snapshot of allocations that were reversed
);
create index if not exists payment_reversals_payment_idx on payment_reversals(payment_id);

-- 5. Fee config (institute-level settings)
create table if not exists fee_config (
  id int primary key default 1,
  due_day smallint not null default 1,  -- day of month when dues are generated (1 = 1st)
  advance_allowed boolean not null default true,
  receipt_prefix text not null default 'RCPT',
  receipt_next_number int not null default 1,
  constraint single_row check (id = 1)
);
insert into fee_config (id) values (1) on conflict (id) do nothing;

-- 5. Enable RLS
alter table monthly_dues enable row level security;
alter table payment_allocations enable row level security;
alter table receipts enable row level security;
alter table payment_reversals enable row level security;
alter table fee_config enable row level security;

drop policy if exists "teacher_all" on monthly_dues;
create policy "teacher_all" on monthly_dues for all to authenticated using (true) with check (true);
drop policy if exists "teacher_all" on payment_allocations;
create policy "teacher_all" on payment_allocations for all to authenticated using (true) with check (true);
drop policy if exists "teacher_all" on receipts;
create policy "teacher_all" on receipts for all to authenticated using (true) with check (true);
drop policy if exists "teacher_all" on payment_reversals;
create policy "teacher_all" on payment_reversals for all to authenticated using (true) with check (true);
drop policy if exists "teacher_all" on fee_config;
create policy "teacher_all" on fee_config for all to authenticated using (true) with check (true);

-- 6. Add receipt_number to fee_payments (for quick lookup)
alter table fee_payments add column if not exists receipt_number text unique;

-- 7. Add advance_amount to fee_payments (tracks advance portion)
alter table fee_payments add column if not exists advance_amount numeric not null default 0 check (advance_amount >= 0);

-- 8. Function to generate monthly dues for all active students
-- Run via pg_cron or manually each month
create or replace function generate_monthly_dues(target_month date)
returns void
language plpgsql
as $$
declare
  student_rec record;
  fee_amount numeric;
  due_date date;
begin
  -- target_month should be first day of month (YYYY-MM-01)
  due_date := date_trunc('month', target_month)::date;

  for student_rec in
    select id, monthly_fee, joining_date from students where active = true
  loop
    -- Skip if student joined after this month
    if date_trunc('month', student_rec.joining_date)::date > due_date then
      continue;
    end if;

    -- Admission month proration
    if date_trunc('month', student_rec.joining_date)::date = due_date then
      -- Prorate by calendar days in month
      fee_amount := round(
        student_rec.monthly_fee *
        (extract(day from (due_date + interval '1 month - 1 day')) - extract(day from student_rec.joining_date) + 1) /
        extract(day from (due_date + interval '1 month - 1 day'))
      );
    else
      fee_amount := student_rec.monthly_fee;
    end if;

    -- Insert or update due
    insert into monthly_dues (student_id, due_month, amount, status)
    values (student_rec.id, due_date, fee_amount,
      case
        when fee_amount = 0 then 'not_due'
        else 'unpaid'
      end)
    on conflict (student_id, due_month) do update set
      amount = excluded.amount,
      status = case when excluded.amount = 0 then 'not_due' else 'unpaid' end;
  end loop;
end;
$$;

-- 7. Function to allocate payment to oldest dues first
create or replace function allocate_payment(payment_id uuid)
returns void
language plpgsql
as $$
declare
  payment_rec record;
  due_rec record;
  remaining_amount numeric;
  alloc_amount numeric;
begin
  -- Get payment details
  select * into payment_rec from fee_payments where id = $1;
  if not found then return; end if;

  remaining_amount := payment_rec.amount - payment_rec.advance_amount;

  -- If there's advance amount, create advance dues record
  if payment_rec.advance_amount > 0 then
    insert into monthly_dues (student_id, due_month, amount, status)
    values (payment_rec.student_id, date_trunc('month', payment_rec.paid_on)::date, payment_rec.advance_amount, 'advance')
    on conflict (student_id, due_month) do update set
      amount = monthly_dues.amount + excluded.amount,
      status = 'advance';
  end if;

  -- Allocate remaining to oldest unpaid/partial dues
  for due_rec in
    select * from monthly_dues
    where student_id = payment_rec.student_id
      and status in ('unpaid', 'partial', 'overdue')
    order by due_month asc
  loop
    if remaining_amount <= 0 then exit; end if;

    if due_rec.status = 'unpaid' then
      if remaining_amount >= due_rec.amount then
        -- Full payment
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, due_rec.amount);
        update monthly_dues set status = 'paid' where id = due_rec.id;
        remaining_amount := remaining_amount - due_rec.amount;
      else
        -- Partial payment
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, remaining_amount);
        update monthly_dues set status = 'partial' where id = due_rec.id;
        remaining_amount := 0;
      end if;
    elsif due_rec.status = 'partial' then
      -- Need to check current paid amount
      -- For simplicity, treat partial same as unpaid with remaining balance
      if remaining_amount >= due_rec.amount then
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, due_rec.amount);
        update monthly_dues set status = 'paid' where id = due_rec.id;
        remaining_amount := remaining_amount - due_rec.amount;
      else
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, remaining_amount);
        remaining_amount := 0;
      end if;
    end if;
  end loop;

  -- If still remaining, create advance credit
  if remaining_amount > 0 then
    insert into monthly_dues (student_id, due_month, amount, status)
    values (
      (select student_id from fee_payments where id = $1),
      date_trunc('month', (select paid_on from fee_payments where id = $1))::date + interval '1 month',
      remaining_amount,
      'advance'
    )
    on conflict (student_id, due_month) do update set
      amount = monthly_dues.amount + excluded.amount;
  end if;
end;
$$;

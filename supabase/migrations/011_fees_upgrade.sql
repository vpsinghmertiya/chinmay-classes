-- Fees Upgrade: Dues Ledger, Receipts, Reversals, Advance Payments
-- Run this in Supabase SQL Editor

-- 1. Add new columns to fee_payments
alter table fee_payments add column if not exists receipt_number text unique;
alter table fee_payments add column if not exists advance_amount numeric not null default 0 check (advance_amount >= 0);

-- 2. Monthly dues ledger
create table if not exists monthly_dues (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  due_month date not null,
  amount numeric not null check (amount >= 0),
  status text not null default 'unpaid' check (status in ('paid','partial','unpaid','overdue','advance','not_due')),
  created_at timestamptz not null default now(),
  unique (student_id, due_month)
);
create index if not exists monthly_dues_student_idx on monthly_dues(student_id, due_month desc);

-- 3. Payment allocations
create table if not exists payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references fee_payments(id) on delete cascade,
  monthly_due_id uuid not null references monthly_dues(id) on delete cascade,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists payment_allocations_payment_idx on payment_allocations(payment_id);
create index if not exists payment_allocations_due_idx on payment_allocations(monthly_due_id);

-- 4. Receipts
create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references fee_payments(id) on delete cascade,
  receipt_number text not null unique,
  receipt_data jsonb not null,
  generated_at timestamptz not null default now(),
  generated_by uuid references auth.users(id)
);
create index if not exists receipts_payment_idx on receipts(payment_id);

-- 6. Fee config
create table if not exists fee_config (
  id int primary key default 1,
  due_day smallint not null default 1,
  advance_allowed boolean not null default true,
  receipt_prefix text not null default 'RCPT',
  receipt_next_number int not null default 1,
  constraint single_row check (id = 1)
);
insert into fee_config (id) values (1) on conflict (id) do nothing;

-- 8. RLS
alter table monthly_dues enable row level security;
alter table payment_allocations enable row level security;
alter table receipts enable row level security;

do $$
declare t text;
begin
  foreach t in array array['monthly_dues','payment_allocations','receipts','payment_reversals']
  loop
    execute format('drop policy if exists "teacher_all" on %I', t);
    execute format('create policy "teacher_all" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- RPC function to generate monthly dues
create or replace function generate_monthly_dues(target_month date)
returns void
language plpgsql
as $$
declare
  student_rec record;
  fee_amount numeric;
  due_date date;
begin
  due_date := date_trunc('month', target_month)::date;

  for student_rec in
    select id, monthly_fee, joining_date from students where active = true
  loop
    if date_trunc('month', student_rec.joining_date)::date > due_date then
      continue;
    end if;

    if date_trunc('month', student_rec.joining_date)::date = due_date then
      fee_amount := round(
        student_rec.monthly_fee *
        (extract(day from (due_date + interval '1 month - 1 day')) - extract(day from student_rec.joining_date) + 1) /
        extract(day from (due_date + interval '1 month - 1 day'))
      );
    else
      fee_amount := student_rec.monthly_fee;
    end if;

    insert into monthly_dues (student_id, due_month, amount, status)
    values (student_rec.id, due_date, fee_amount,
      case when fee_amount = 0 then 'not_due' else 'unpaid' end)
    on conflict (student_id, due_month) do update set
      amount = excluded.amount,
      status = case when excluded.amount = 0 then 'not_due' else 'unpaid' end;
  end loop;
end;
$$;

-- Allocate payment to oldest dues
create or replace function allocate_payment(payment_id uuid)
returns void
language plpgsql
as $$
declare
  payment_rec record;
  due_rec record;
  remaining_amount numeric;
  paid_so_far numeric;
  remaining_due numeric;
begin
  select * into payment_rec from fee_payments where id = $1;
  if not found then return; end if;

  -- Handle advance amount
  if (payment_rec.advance_amount || 0) > 0 then
    insert into monthly_dues (student_id, due_month, amount, status)
    values (payment_rec.student_id, date_trunc('month', payment_rec.paid_on)::date, payment_rec.advance_amount, 'advance')
    on conflict (student_id, due_month) do update set
      amount = monthly_dues.amount + excluded.amount,
      status = 'advance';
  end if;

  remaining_amount := payment_rec.amount - (payment_rec.advance_amount || 0);

  for due_rec in
    select * from monthly_dues
    where student_id = payment_rec.student_id
      and status in ('unpaid', 'partial', 'overdue')
    order by due_month asc
  loop
    if remaining_amount <= 0 then exit; end if;

    if due_rec.status = 'unpaid' then
      if remaining_amount >= due_rec.amount then
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, due_rec.amount);
        update monthly_dues set status = 'paid' where id = due_rec.id;
        remaining_amount := remaining_amount - due_rec.amount;
      else
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, remaining_amount);
        update monthly_dues set status = 'partial' where id = due_rec.id;
        remaining_amount := 0;
      end if;
    elsif due_rec.status = 'partial' then
      -- Calculate remaining balance
      select coalesce(sum(amount), 0) into paid_so_far
      from payment_allocations where monthly_due_id = due_rec.id;
      remaining_due := due_rec.amount - paid_so_far;
      if remaining_amount >= remaining_due then
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, remaining_due);
        update monthly_dues set status = 'paid' where id = due_rec.id;
        remaining_amount := remaining_amount - remaining_due;
      else
        insert into payment_allocations (payment_id, monthly_due_id, amount)
        values ($1, due_rec.id, remaining_amount);
        remaining_amount := 0;
      end if;
    end if;
  end loop;

  if remaining_amount > 0 then
    insert into monthly_dues (student_id, due_month, amount, status)
    values (
      (select student_id from fee_payments where id = $1),
      (date_trunc('month', (select paid_on from fee_payments where id = $1))::date + interval '1 month')::date,
      remaining_amount,
      'advance'
    )
    on conflict (student_id, due_month) do update set
      amount = monthly_dues.amount + excluded.amount;
  end if;
end;
$$;

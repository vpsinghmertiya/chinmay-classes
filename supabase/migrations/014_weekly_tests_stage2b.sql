BEGIN;

-- Stage 2B: reliable weekly-test subject snapshots and atomic mark editing.
-- Non-destructive: existing weekly tests/results are retained and snapshots are backfilled.

alter table public.weekly_tests
  add column if not exists subject_snapshot jsonb not null default '[]'::jsonb,
  add column if not exists feedback text,
  add column if not exists verdict text;

-- Preserve legacy subjects from saved results; for unmarked tests, use learning records
-- from the test's already-saved Monday..Sunday range. No marks are fabricated.
update public.weekly_tests wt
set subject_snapshot = coalesce((
  select jsonb_agg(
    jsonb_build_object(
      'subject_id', src.id,
      'name', src.name,
      'max_marks', src.max_marks,
      'source', src.source,
      'topic_count', src.topic_count
    ) order by src.name
  )
  from (
    select
      s.id,
      s.name,
      coalesce(
        (select max(tr.marks_total)
         from public.test_results tr
         where tr.weekly_test_id = wt.id and tr.subject_id = s.id),
        100
      ) as max_marks,
      case when exists (
        select 1 from public.test_results tr
        where tr.weekly_test_id = wt.id and tr.subject_id = s.id
      ) then 'legacy_result' else 'daily_learning' end as source,
      (select count(distinct dlr.topic_id)
       from public.daily_learning_records dlr
       where dlr.student_id = wt.student_id
         and dlr.subject_id = s.id
         and dlr.record_date between wt.week_start and wt.week_end
         and dlr.topic_id is not null) as topic_count
    from public.subjects s
    where exists (
      select 1 from public.test_results tr
      where tr.weekly_test_id = wt.id and tr.subject_id = s.id
    ) or exists (
      select 1 from public.daily_learning_records dlr
      where dlr.student_id = wt.student_id
        and dlr.subject_id = s.id
        and dlr.record_date between wt.week_start and wt.week_end
    )
  ) src
), '[]'::jsonb)
where wt.subject_snapshot = '[]'::jsonb;

-- Protect marks from impossible values and prevent duplicate subject rows per test.
alter table public.test_results
  drop constraint if exists test_results_marks_obtained_nonnegative,
  drop constraint if exists test_results_marks_not_over_total;
alter table public.test_results
  add constraint test_results_marks_obtained_nonnegative check (marks_obtained >= 0),
  add constraint test_results_marks_not_over_total check (marks_obtained <= marks_total);

create unique index if not exists test_results_weekly_test_subject_uidx
  on public.test_results(weekly_test_id, subject_id);

-- One RPC = one database transaction. Blank marks are omitted from p_results,
-- so they remain unentered; the previous result set is replaced atomically.
create or replace function public.save_weekly_test_marks(
  p_weekly_test_id uuid,
  p_subjects jsonb,
  p_results jsonb,
  p_feedback text,
  p_verdict text
) returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_test public.weekly_tests%rowtype;
  v_subject jsonb;
  v_result jsonb;
  v_subject_id uuid;
  v_max numeric;
  v_obtained numeric;
  v_original_count integer;
  v_new_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if jsonb_typeof(p_subjects) is distinct from 'array'
     or jsonb_typeof(p_results) is distinct from 'array' then
    raise exception 'Invalid weekly-test payload';
  end if;

  select * into v_test
  from public.weekly_tests
  where id = p_weekly_test_id
  for update;

  if not found then
    raise exception 'Weekly test not found';
  end if;

  v_original_count := jsonb_array_length(coalesce(v_test.subject_snapshot, '[]'::jsonb));
  v_new_count := jsonb_array_length(p_subjects);
  if v_original_count < 1 or v_new_count <> v_original_count then
    raise exception 'The saved subject list cannot be changed while editing marks';
  end if;

  -- Allow max-mark changes, but never allow subject IDs or saved names to change.
  for v_subject in select value from jsonb_array_elements(p_subjects)
  loop
    v_subject_id := (v_subject->>'subject_id')::uuid;
    v_max := (v_subject->>'max_marks')::numeric;

    if coalesce(trim(v_subject->>'name'), '') = '' or v_max is null or v_max <= 0 then
      raise exception 'Every subject needs a name and maximum marks greater than zero';
    end if;

    if not exists (
      select 1
      from jsonb_array_elements(v_test.subject_snapshot) as old_subject(value)
      where old_subject.value->>'subject_id' = v_subject_id::text
        and old_subject.value->>'name' = v_subject->>'name'
    ) then
      raise exception 'Subject snapshot mismatch';
    end if;
  end loop;

  if (
    select count(distinct value->>'subject_id')
    from jsonb_array_elements(p_subjects)
  ) <> v_new_count then
    raise exception 'Duplicate subjects are not allowed';
  end if;

  for v_result in select value from jsonb_array_elements(p_results)
  loop
    v_subject_id := (v_result->>'subject_id')::uuid;
    v_obtained := (v_result->>'marks_obtained')::numeric;

    select (value->>'max_marks')::numeric into v_max
    from jsonb_array_elements(p_subjects)
    where value->>'subject_id' = v_subject_id::text;

    if v_max is null or v_obtained is null or v_obtained < 0 or v_obtained > v_max then
      raise exception 'Marks must be between zero and the subject maximum';
    end if;
  end loop;

  if (
    select count(distinct value->>'subject_id')
    from jsonb_array_elements(p_results)
  ) <> jsonb_array_length(p_results) then
    raise exception 'Duplicate result subjects are not allowed';
  end if;

  delete from public.test_results where weekly_test_id = p_weekly_test_id;

  for v_result in select value from jsonb_array_elements(p_results)
  loop
    v_subject_id := (v_result->>'subject_id')::uuid;
    select (value->>'max_marks')::numeric into v_max
    from jsonb_array_elements(p_subjects)
    where value->>'subject_id' = v_subject_id::text;

    insert into public.test_results (
      weekly_test_id, subject_id, marks_obtained, marks_total
    ) values (
      p_weekly_test_id, v_subject_id,
      (v_result->>'marks_obtained')::numeric, v_max
    );
  end loop;

  update public.weekly_tests
  set subject_snapshot = p_subjects,
      feedback = nullif(trim(coalesce(p_feedback, '')), ''),
      verdict = nullif(trim(coalesce(p_verdict, '')), ''),
      status = case when jsonb_array_length(p_results) > 0 then 'marked' else 'generated' end
  where id = p_weekly_test_id;
end;
$$;

revoke all on function public.save_weekly_test_marks(uuid, jsonb, jsonb, text, text) from public;
revoke all on function public.save_weekly_test_marks(uuid, jsonb, jsonb, text, text) from anon;
grant execute on function public.save_weekly_test_marks(uuid, jsonb, jsonb, text, text) to authenticated;

COMMIT;

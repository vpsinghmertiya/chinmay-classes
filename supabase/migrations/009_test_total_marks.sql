-- Add total_marks to worksheets for custom test scoring (e.g., 15 questions = 50 marks)
-- Non-destructive, safe to re-run.
alter table worksheets add column if not exists total_marks smallint check (total_marks > 0);

-- For existing class tests, default total_marks to question count
update worksheets w
set total_marks = (
  select count(*) from worksheet_questions wq where wq.worksheet_id = w.id
)
where w.student_id is null and w.total_marks is null;

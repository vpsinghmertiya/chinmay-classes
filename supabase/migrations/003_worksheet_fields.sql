-- Phase 3: extra worksheet fields
alter table worksheets add column if not exists mode text check (mode in ('new','practice','simple'));
alter table worksheets add column if not exists difficulty smallint;
alter table worksheets add column if not exists teaching_note text;
alter table worksheets add column if not exists teacher_note text;

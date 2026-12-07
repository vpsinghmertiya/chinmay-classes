-- Add 'manual' mode to worksheets mode check constraint
-- Safe to re-run.
alter table worksheets drop constraint if exists worksheets_mode_check;
alter table worksheets add constraint worksheets_mode_check check (mode in ('new','practice','simple','manual'));

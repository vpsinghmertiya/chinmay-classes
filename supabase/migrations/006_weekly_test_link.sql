-- Phase 5: link weekly tests to their question worksheet
alter table weekly_tests add column if not exists worksheet_id uuid references worksheets(id) on delete set null;

# PROJECT_STATUS — CHINMAY CLASSES

## Deployment state: LIVE (Vercel + Supabase, teacher-tested)

## Working modules (audited)
- Login (teacher-only, email/password, signup disabled) ✅ teacher-tested
- Dashboard: live stats (students, worksheets today, revision, fees pending, absent today) ✅
- Students: add/edit/delete, class + school + monthly fee + subjects, search/filter ✅
- Topics: per class+subject, bulk add box, sequence ordering ✅
- Learning records: per-student topic/status/date/questions/note, progression rules ✅
- AI worksheets (Gemini): setup page, validation, approve & assign, question bank ✅ (Gemini free tier; 503s retry with fallback model)
- Worksheet PDF: browser-rendered A4, answer key, Storage upload, print ✅
- Attendance: daily, per class, upsert ✅
- Fees: monthly per student, payments, totals ✅
- Reports: student report (charts, mastered/revise lists, weekly test %), class overview ✅
- Weekly tests (/tests): per-student tests from question bank, per-subject marks ✅
- Class Progress (/class-progress): record topic for ALL students of a class in one submit ✅ (code verified; test once after deploy)
- Class Tests (/class-tests): ONE paper for the whole class — NEW, rebuilt clean
  - Choose class + subject → topics appear UNCHECKED (teacher ticks only what she wants)
  - Questions: approved question_bank first; if empty, AI generates once for the ticked topics
  - Test page: questions with answers, print paper (CHINMAY CLASSES header), marks table (one number per student), delete
  - Migration 008_group_tests.sql REQUIRED (worksheets.student_id nullable + class_test_marks table with RLS)

## What was broken and how it was fixed (2026-12-07)
- Root cause of all "server-side exception" errors on /class-tests: a page.jsx AND a route.js
  existed at the SAME path — invalid in Next.js App Router. All route.js/generate.js files deleted.
- /class-tests rebuilt with the same proven pattern as the rest of the app (page + server actions).
- /marks-entry deleted; marks entry now lives on each class test's own page (simpler, one table).
- supabase.raw("IN", ...) misuse removed everywhere; only .in("col", array) is used now.

## Deploy checklist (teacher)
1. Supabase SQL Editor → run 008_group_tests.sql (paste file contents, Run). Others (001–007) already applied.
2. Push code: git add . → git commit -m "Class tests rebuilt" → git push (Vercel auto-deploys).
3. Test: Class Tests → pick class + subject → Show topics → tick SOME topics (not all by default) → Generate → print → enter marks.

## Known limits (by design, confirmed with teacher)
- Fees: monthly, per student, no sibling discount; single current fee figure.
- Classes 3–10 topics: added via bulk box on Topics page.
- PDF text is browser-rendered (image) so Hindi/emoji always print correctly.
- Weekly test per-student pool grows as more worksheets are approved; Class Tests can fall back to AI if the bank is empty.

## Weekly Tests Stage 2B — feature branch only (2026-12-17)
- Implementation prepared on `feature/weekly-tests-stage2b`; production `main` is unchanged.
- Monday–Sunday selected-week filtering, teacher subject selection, permanent subject snapshots, per-subject maximum marks, editable marks, blank-as-unentered behavior, atomic result saving, comparison verdicts, and student-report integration are implemented in the feature branch.
- Database migration: `supabase/migrations/014_weekly_tests_stage2b.sql` (not applied to production).
- Verification guide: `docs/weekly-tests-stage2b.md`.
- Build and live workflow testing remain pending; do not merge or deploy until migration and checklist testing are complete.

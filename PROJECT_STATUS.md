# PROJECT_STATUS — CHINMAY CLASSES

## Phase 1: COMPLETE (teacher tested fully)

## Phase 2: ACCEPTED by teacher (working). Delete-record fix (recalculates topic progress) written; teacher deferred re-testing.
Written:
- supabase/migrations/002_seed_topics.sql (starter topics: Nursery/Prep English, Maths, Mental Ability; Hindi Nursery–Class 2; the Hindi class split is my arrangement of the teacher's list, editable on Topics page)
- Topics page (/topics): list/add/delete topics per class+subject
- Student profile: one card per subject with last taught topic, status, recommended next topic, record form (topic, 6 statuses, questions done/total, date, note, next-topic override), 6-day history, per-topic progress, teacher observations
- Rules (lib/progression.js, learning-actions.js): advances only when status = Learned (or teacher override); Needs practice / Not learned repeat same topic; assigned/completed/checked never mark mastery
- Dashboard now uses IST dates; "Pending work" = records assigned/completed
- Deleting a record recalculates that topic's progress from remaining records (fixed after teacher test)

Pending: run 002 SQL in Supabase; upload changed files (app/, components/, lib/, supabase/, PROJECT_STATUS.md); test on Vercel.
Env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (set).
Known errors: none observed (untested).

## Next step
After Phase 2 is tested: Phase 3 AI worksheet generation (needs GEMINI_API_KEY server-side, Gemini model choice, JSON validation of questions).

## Phase 3: CODE WRITTEN, only the question validator unit-tested (7/10 sample questions kept, bad ones rejected). Gemini call, pages and DB writes NOT tested.
- supabase/migrations/003_worksheet_fields.sql (run in Supabase): worksheets.mode, difficulty, teaching_note, teacher_note
- lib/gemini.js (server-only REST call, 28s timeout, 1 retry), lib/worksheet.js (prompt, 7 question types, validation, duplicate check vs earlier questions)
- /students/[id]/worksheet/[subjectId]: setup page (topic, mode new/practice/simple, difficulty, count, extra instruction)
- /worksheets/[id]: preview with CHINMAY CLASSES header, answers shown, remove question, Approve & assign (creates 'assigned' learning record, saves AI questions to question_bank), Discard
- Subject cards now show previous worksheet + Generate worksheet button
- Env needed: GEMINI_API_KEY (server only, Vercel), optional GEMINI_MODEL (default gemini-2.5-flash)
- Not built yet (Phase 4): PDF, print, download, storage upload. Emoji pictures need a PDF-safe approach (embed emoji images/fonts).
## Next step
Teacher adds GEMINI_API_KEY in Vercel, runs 003 SQL, uploads app/ components/ lib/ supabase/ PROJECT_STATUS.md, tests generation. Then Phase 4.

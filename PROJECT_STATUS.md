# PROJECT_STATUS — CHINMAY CLASSES

## Phase 1: Deployed on Vercel; login page loads. Student CRUD/filters NOT yet confirmed by teacher. Do not mark complete until confirmed.

## Phase 2: CODE WRITTEN, NOT TESTED (not complete)
Written:
- supabase/migrations/002_seed_topics.sql (starter topics: Nursery/Prep English, Maths, Mental Ability; Hindi Nursery–Class 2; the Hindi class split is my arrangement of the teacher's list, editable on Topics page)
- Topics page (/topics): list/add/delete topics per class+subject
- Student profile: one card per subject with last taught topic, status, recommended next topic, record form (topic, 6 statuses, questions done/total, date, note, next-topic override), 6-day history, per-topic progress, teacher observations
- Rules (lib/progression.js, learning-actions.js): advances only when status = Learned (or teacher override); Needs practice / Not learned repeat same topic; assigned/completed/checked never mark mastery
- Dashboard now uses IST dates; "Pending work" = records assigned/completed
- Deleting a record does NOT revert student_topic_progress (known limitation)

Pending: run 002 SQL in Supabase; upload changed files (app/, components/, lib/, supabase/, PROJECT_STATUS.md); test on Vercel.
Env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (set).
Known errors: none observed (untested).

## Next step
After Phase 2 is tested: Phase 3 AI worksheet generation (needs GEMINI_API_KEY server-side, Gemini model choice, JSON validation of questions).

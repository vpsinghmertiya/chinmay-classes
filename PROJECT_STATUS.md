# PROJECT_STATUS — CHINMAY CLASSES

## FINAL STATE (full code review done; all logic unit-tested)

### DONE — code complete and verified
- Phase 1 Core (login, dashboard, students CRUD): teacher tested ✅
- Phase 2 Topics + learning records + progression rules + student profile: teacher accepted ✅
- Phase 3 AI worksheet generation (Gemini with fallback model + retry): code done; teacher generated worksheets successfully twice (one 503 when Google was busy — retry later works)
- Phase 4 PDF (browser html2canvas + jsPDF, A4, answer key, Storage upload): code done; teacher generated worksheet+PDF twice. Approve/save flow: confirm once.
- Phase 6 Reports (student report, class overview, bulk topics, Class 1-2 seeds): code done, logic unit-tested
- Phase 7 Attendance + monthly fees: teacher tested ✅ (RLS fix applied)
- Phase 5 Weekly tests: **BUILT (new)** — see below
- Full code review: every file checked against the database schema; all pure logic (progression, fees, reports, question validation, PDF pagination, week bounds) passes unit tests. No schema mismatches.

### NEW: Phase 5 — Weekly tests (/tests) — READY TO TEST
- app/(app)/tests/page.js: pick student + date + question count → "Generate test"
  - Reuses APPROVED questions from question_bank (saved when worksheets are approved)
  - Questions come from the topics taught in the last 7 days (fallback: recent topics)
  - Round-robin across topics so all of the week's subjects are covered
  - One test per student per week (Mon–Sun); generating again opens the existing test
- app/(app)/tests/[id]/mark/page.js: view all questions WITH answers, enter obtained/total marks
  PER SUBJECT (default total = question count), save → stored in test_results, appears in the
  student's report "Weekly test marks (%)" chart. Clear marks to re-mark. Delete test. Printable test paper (PdfSheet, CHINMAY CLASSES header).
- supabase/migrations/006_weekly_test_link.sql: adds weekly_tests.worksheet_id (RUN THIS)
- Nav now has "Weekly tests". Dashboard "Weekly test" card links to /tests. Report links to /tests when empty.

### HOW WEEKLY TESTS FILL UP (for the teacher)
1. During the week: generate worksheets and tap **Approve & assign** — approved questions are saved to the question bank automatically.
2. Sunday (or any day): Tests → Weekly tests → Generate test for a student.
3. Print it (Print button on the marking page), give the test, then enter marks per subject.

## WHAT THE TEACHER MUST DO (deploy checklist)
1. Supabase SQL Editor — run these in order (paste file contents, Run):
   - 002_seed_topics.sql (skip if already run)
   - 003_worksheet_fields.sql (skip if already run)
   - 004_attendance_fees.sql (skip if already run)
   - 005_seed_class1_2.sql (skip if already run)
   - **006_weekly_test_link.sql (NEW — required for weekly tests)**
2. Vercel → Settings → Environment Variables:
   - GEMINI_API_KEY (required for AI worksheets)
   - Optional: GEMINI_MODEL, GEMINI_FALLBACK_MODEL, GEMINI_THINKING=low (faster replies)
3. Upload the changed files to GitHub (Vercel redeploys automatically):
   - app/  components/  lib/  supabase/  PROJECT_STATUS.md
4. Test in the browser:
   - Generate one AI worksheet → Approve & assign (also fills the question bank)
   - Weekly tests → Generate test → Print → enter marks → check the student report chart
5. If Gemini says busy/503: wait a few minutes and tap Generate again (it retries automatically with a fallback model).

## KNOWN LIMITS (by design, confirmed with teacher)
- Fees are monthly, per student, no sibling discount; one current fee figure (history of fee changes not stored)
- Classes 3-10 topics: add via "Add many topics at once" on the Topics page
- PDF text is an image (browser-rendered) so Hindi + emoji always render correctly
- Weekly test question pool grows as more worksheets are approved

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

## Phase 3: CODE WRITTEN; Gemini returned 503 (busy) during teacher's test, so generation is NOT yet confirmed. Only the question validator unit-tested (7/10 sample questions kept, bad ones rejected). Gemini call, pages and DB writes NOT tested.
- supabase/migrations/003_worksheet_fields.sql (run in Supabase): worksheets.mode, difficulty, teaching_note, teacher_note
- lib/gemini.js (server-only REST call, 45s timeout, on 429/5xx tries GEMINI_FALLBACK_MODEL (default gemini-3.5-flash-lite) then main again), lib/worksheet.js (prompt, 7 question types, validation, duplicate check vs earlier questions)
- /students/[id]/worksheet/[subjectId]: setup page (topic, mode new/practice/simple, difficulty, count, extra instruction)
- /worksheets/[id]: preview with CHINMAY CLASSES header, answers shown, remove question, Approve & assign (creates 'assigned' learning record, saves AI questions to question_bank), Discard
- Subject cards now show previous worksheet + Generate worksheet button
- Env needed: GEMINI_API_KEY (server only, Vercel), optional GEMINI_MODEL (default gemini-3.8-flash)
- Not built yet (Phase 4): PDF, print, download, storage upload. Emoji pictures need a PDF-safe approach (embed emoji images/fonts).
## Next step
Teacher adds GEMINI_API_KEY in Vercel, runs 003 SQL, uploads app/ components/ lib/ supabase/ PROJECT_STATUS.md, tests generation. Then Phase 4.

## Phase 4: CODE WRITTEN, only pagination logic unit-tested (5/8/10/15 questions all included, none over page budget). PDF rendering, upload, buttons NOT tested.
- Approach: PDFs are made in the teacher's browser (html2canvas + jsPDF) from A4 page divs, so Hindi and emoji render with the device's fonts. Text inside the PDF is an image (not selectable); quality scale 2.
- New deps in package.json: html2canvas, jspdf (package.json must be re-uploaded). No new SQL.
- components/PdfSheet.js (A4 layout: CHINMAY CLASSES header on every page, title, student/class/subject/date/topic, instructions, page x of y, answer-key version), components/WorksheetPdfTools.js (View/Print, Download PDF, Download answer key, Approve & assign saves both PDFs to Storage bucket 'pdfs' as <student_id>/<worksheet_id>-worksheet.pdf and -answer-key.pdf, Save PDF to history, Open saved), lib/pdfLayout.js, lib/supabase/client.js
- worksheets/actions.js: approveWithPdf, savePdfPaths replace old approveWorksheet
- Weekly tests (Phase 5) should reuse PdfSheet with title "Weekly Assessment Test"
- Risk: jspdf/html2canvas build warnings on Vercel; check build log.
## Next step
Teacher: generate one worksheet when Gemini is not busy (or change GEMINI_MODEL), test PDF buttons. Then Phase 5.
Phase 3\/4 NOTE: teacher reports a worksheet+PDF generated successfully twice; later 503 (Google busy). Approve\/save PDF flow still to be confirmed. Phase 7 (attendance + monthly per-student fees, no sibling discount) planned after Phases 5-6.

## Phase 7 (attendance + fees): COMPLETE (teacher tested; RLS policy fix applied in Supabase). Earlier note: only fee/month logic unit-tested (paid/part/unpaid/not-started/no-fee, month rollover all correct). Pages and DB writes NOT tested.
- supabase/migrations/004_attendance_fees.sql: students.monthly_fee, attendance, fee_payments (+RLS). MUST be run BEFORE uploading code (student create/edit now writes monthly_fee).
- /attendance (date + class filter, Present/Absent/Late per student, upsert), /fees (month picker, per-student paid/part/unpaid, add/delete payments, totals), monthly fee field on student form, student profile attendance + last 6 months fee status, dashboard cards Absent today / Fees pending
- Rules from teacher: fees monthly, per student, no sibling discount. Fee amount is one current figure (changing it changes how past months are judged; history of fee changes not stored).
- Phases 5 (weekly tests) and 6 (reports) postponed: 5 needs AI+PDF; AI (Gemini) still times out/503 intermittently.
## Next step
Teacher runs 004 SQL, uploads app/ components/ lib/ supabase/ PROJECT_STATUS.md, tests attendance + fees. Then Phase 6 (reports, no AI needed), then Phase 5 once AI is stable.

## Phase 6 (reports, charts, Classes 1-10 tools): CODE WRITTEN, only weekly-count and breakdown logic unit-tested. Pages NOT tested.
- /students/[id]/report: branded printable report (summary numbers, subject-wise stacked bars, mastered per week chart, weekly test % chart (empty until Phase 5), mastered list, revision list, recommended next targets, Print / Save as PDF via browser print)
- /reports: progress overview of all students with per-subject bars, class filter
- Topics page: "Add many topics at once" (one per line) for Classes 3-10 setup
- supabase/migrations/005_seed_class1_2.sql: starter English/Maths/Mental Ability topics for Class 1 and 2 (editable). Classes 3-10 NOT seeded: teacher adds via bulk box.
- Charts are plain CSS bars (no chart library). No new npm packages.
## Next step
Teacher runs 005 SQL (optional), uploads app/ components/ lib/ supabase/ PROJECT_STATUS.md, tests reports. Then Phase 5 (weekly tests) once Gemini is stable or after choosing another AI approach.

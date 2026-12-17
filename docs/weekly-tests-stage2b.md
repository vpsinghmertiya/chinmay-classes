# Stage 2B — Weekly Tests

## Implementation scope
- Weekly ranges are calculated Monday through Sunday from the teacher-selected date.
- One weekly test per student per week remains enforced by the existing unique constraint on `(student_id, week_end)`.
- Daily Learning subjects are suggestions; the teacher chooses the final subjects. Assigned student subjects can also be selected.
- Each test stores a permanent JSON subject snapshot (subject ID, saved name, maximum marks, source and topic count).
- Each subject has its own maximum marks. Different students can have different subject lists.
- Blank obtained marks are omitted from `test_results`; they are not stored as zero.
- Editing uses one Postgres RPC transaction to replace saved results, update maximum marks and feedback, and calculate test status without a delete/insert partial-save window.
- Verdict comparisons use the latest earlier result for the same subject: improvement >= +15 percentage points, decline <= -5 percentage points, consistent progress when every comparable subject is stable/improving, focus required for any entered result below 40%, and baseline when no comparable result exists.
- Student report shows saved historical subject names, combined weekly marks, subject-wise weekly results, verdict and teacher feedback.

## Files changed
- `app/(app)/tests/page.js`
- `app/(app)/tests/actions.js`
- `app/(app)/tests/[id]/mark/page.js`
- `app/(app)/students/[id]/report/page.js`
- `supabase/migrations/014_weekly_tests_stage2b.sql`

## Database migration
Before testing the new Weekly Tests flow against Supabase, review and apply `014_weekly_tests_stage2b.sql` in the intended database. It:
1. Adds `subject_snapshot`, `feedback`, and `verdict` columns to `weekly_tests`.
2. Backfills snapshots from existing result rows or Daily Learning records inside each test's saved week.
3. Adds mark-range checks and a unique weekly-test/subject index. Existing live data was checked before authoring: no duplicate subject rows and no marks outside their totals were found.
4. Adds `save_weekly_test_marks`, an authenticated, security-invoker RPC. Existing RLS policies remain enabled; execution is revoked from PUBLIC/anon and granted to authenticated.

This migration has **not** been applied to production. Do not deploy the application to production until the migration is reviewed and applied by the teacher.

## Local verification
From PowerShell:
```powershell
Set-Location "F:\try chin in free"
git fetch origin
$localBranch = git branch --list "feature/weekly-tests-stage2b"
if ($localBranch) {
  git switch feature/weekly-tests-stage2b
} else {
  git switch --track -c feature/weekly-tests-stage2b origin/feature/weekly-tests-stage2b
}
git pull origin feature/weekly-tests-stage2b
npm install
npm run build
```

The repository currently has no `lint` script in `package.json`. If one is added later, run it as part of verification. The build verifies compilation only; full database workflow testing requires an isolated development database with migration 014 applied. Do not apply it to production without explicit approval.

## Manual test checklist
- [ ] Select a Monday date; confirm week Monday–Sunday.
- [ ] Select a Sunday date; confirm the same week boundaries.
- [ ] Select a midweek date; confirm the same week boundaries.
- [ ] Confirm Daily Learning subjects are suggested and preselected.
- [ ] Add/remove assigned subjects before creating the test.
- [ ] Confirm a student can have one subject while another has several.
- [ ] Confirm a second create attempt for the same student/week opens the existing test.
- [ ] Change maximum marks independently for two subjects.
- [ ] Save one entered mark and leave another obtained field blank; confirm only the entered result is saved.
- [ ] Edit a saved mark and maximum; confirm the result updates without duplicate rows.
- [ ] Clear one obtained field and save; confirm that subject becomes unentered, not zero.
- [ ] Try a negative mark and a mark above the maximum; confirm validation rejects both without changing existing data.
- [ ] Double-submit / refresh after save; confirm there is still one weekly test and one result per subject.
- [ ] Change Daily Learning records or student subject assignments after test creation; confirm the saved test subject names/list do not change.
- [ ] Test +15 percentage-point improvement, -5 percentage-point decline, stable comparison, and a result below 40%.
- [ ] Test a student with no previous comparable subject result; confirm baseline message.
- [ ] Save all obtained fields blank; confirm no result rows are created and no baseline verdict is shown.
- [ ] Open student report; confirm combined weekly marks, subject-wise results, feedback and verdict.
- [ ] Confirm missing subjects/marks are excluded from averages and comparisons.

## Deployment safety
- Work is isolated on `feature/weekly-tests-stage2b`.
- A pre-change backup branch exists: `backup/weekly-tests-stage2b-preimplementation`.
- Do not merge to `main`, apply production migrations, or deploy to production without explicit teacher approval.

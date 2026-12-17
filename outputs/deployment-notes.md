# Quick Marks Entry - Deployment Notes

## Error Fixed
Error: "Application error: a server-side exception has occurred"
Digest: 2447317943

**Root Cause:** Link parameter names mismatch
- Old: `?class=...&subject=...`
- New: `?classId=...&subjectId=...`

The `quickMarksEntry` action expects `classId` and `subjectId` from the query string, but the link was passing `class` and `subject`.

## Fix Applied
In `app/(app)/class-tests/page.jsx`, line ~70:
```
Changed:  ?class=${searchParams?.class || ""}&subject=${searchParams?.subject || ""}
To:       ?classId=${searchParams?.class || ""}&subjectId=${searchParams?.subject || ""}
```

## Files Modified
1. `app/(app)/class-tests/page.jsx` — Fixed link parameter names
2. `app/(app)/class-tests/quick/page.js` — New page for quick marks entry
3. `app/(app)/class-tests/actions.js` — Added `quickMarksEntry` action function

## Deployment Commands
```bash
cd F:\try chin in free
git add .
git commit -m "quick marks entry: fix link params + new page + action"
git push
vercel deploy
```

## After Deploy
1. Go to `/class-tests` — select a class + subject
2. Click **"Quick marks"** button in header
3. See all students in that class
4. Enter marks per student (out of total)
5. Click **"Save all marks"**
6. Marks appear in each student's report → Weekly/Monthly tabs

## Infrastructure (No New Tables)
- Uses existing `class_test_marks` table
- Uses existing `students`, `subjects`, `classes` tables
- No AI, no worksheet generation, no question bank needed

## Time to Build
~2 hours for all changes above

## Rollback
If anything fails, the old class tests flow (`/class-tests → create test → enter marks`) still works exactly as before.
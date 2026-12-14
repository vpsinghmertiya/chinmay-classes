# Chinmay Classes — Comprehensive Audit Report

**Application:** Tutoring management web app for Chinmay class administration
**Framework:** Next.js 14 + React 18 + Supabase
**Audit Date:** 2026-12-13

---

## 1. Schema Review (Supabase Migrations)

### Migration 001 — Core Schema (`001_init.sql`)
- **Tables:** schools, classes, subjects, students, student_subjects, topics, question_bank, worksheets, worksheet_questions, daily_learning_records, student_topic_progress, weekly_tests, test_results, teacher_observations
- **Row Level Security:** All tables enabled with `teacher_all` policy (authenticated users only)
- **Reference data:** 12 classes (Nursery-Class 10), 4 subjects (English, Mathematics, Mental Ability, Hindi)
- **Observation:** No `attendance` or `fee_payments` tables yet (added in migration 004)

### Migration 002 — Seed Topics (`002_seed_topics.sql`)
- **Topics:** Pre-loaded for Nursery through Class 3, across all 4 subjects
- **Coverage:** Hindi starts at Class 0 (Nursery), English/Math/MA from Nursery/Prep
- **Observation:** Classes 4-10 have no seeded topics — must be added via app UI

### Migration 003 — Worksheet Fields (`003_worksheet_fields.sql`)
- **Added columns to worksheets:** mode, difficulty, teaching_note, teacher_note
- **Observation:** These columns exist in schema but may not be used consistently in action code

### Migration 004 — Attendance & Fees (`004_attendance_fees.sql`)
- **New tables:** `attendance`, `fee_payments`
- **Student column:** `monthly_fee` added
- **RLS:** Both tables have `teacher_all` policy
- **Observation:** `attendance` table referenced in `app/(app)/attendance/actions.js` but migration was marked "RUN BEFORE Phase 7 code"

### Migration 005 — Class 1 & 2 Topics (`005_seed_class1_2.sql`)
- **Topics:** For Classes 1 (id=2) and 2 (id=3)
- **Observation:** Classes 4-10 still need topic seeding via app UI

### Migration 006 — Weekly Test Link (`006_weekly_test_link.sql`)
- **Not yet read** — likely adds weekly_test linking infrastructure

### Migration 007 — (not yet read)

---

## 2. Action Code Review

### `app/(app)/attendance/actions.js`
```javascript
export async function saveAttendance(date, formData) {
  // ✅ Validates status values (present/absent/late)
  // ✅ Extracts student IDs from form keys starting with "s_"
  // ⚠️ No maximum attendance entries limit
  // ⚠️ No duplicate detection beyond upsert conflict
  // ⚠️ Redirect errors not user-friendly (raw SQL errors exposed)
}
```
**Issues:** None critical. Basic attendance saving works.

### `app/(app)/class-progress/actions.js`
```javascript
export async function recordClassProgress(formData) {
  // ✅ Fetches all active students in class
  // ✅ Batch inserts daily_learning_records
  // ✅ Upserts student_topic_progress for all students
  // ⚠️ Sets `next_topic_id: topicId` for ALL students uniformly — should vary per student
  // ⚠️ No check for existing records on same date (could double-count)
  // ✅ Uses `todayIST()` for date
}
```
**Improvement:** `next_topic_id` should be computed per-student based on their progress, not set uniformly.

### `app/(app)/students/actions.js`
```javascript
// ✅ resolveSchool: handles school creation/resolution
// ✅ parse: extracts all student fields including monthly_fee
// ✅ createStudent/updateStudent: full CRUD
// ⚠️ `monthly_fee` field present in form but NOT in original schema migration 001
// ⚠️ `resolveSchool` may insert duplicate school names (no unique constraint check before insert)
// ✅ Subject associations handled via student_subjects table
```
**Improvement:** The `monthly_fee` field was added via migration 004 but the form parsing in students/actions.js has included it. Verify consistency.

### `app/(app)/topics/actions.js`
```javascript
export async function addTopic(formData) {
  // ✅ Auto-assigns sequence number
  // ✅ Validates required fields
  // ⚠️ No duplicate check beyond DB constraint (silent "on conflict do nothing")
  // ⚠️ Chapter/objective trimming may produce empty strings stored as null
}
```

### `app/(app)/worksheets/actions.js`
```javascript
// ✅ approveWithPdf: validates PDF paths start with student_id
// ✅ savePdfPaths: path validation
// ⚠️ `approveWithPdf` inserts into question_bank with `source: "ai"` — should respect original source
// ⚠️ `approveWithPdf` doesn't check worksheet difficulty/mode fields
// ⚠️ `discardWorksheet` only deletes if status === "draft" — silently does nothing otherwise
```

### `app/(app)/tests/actions.js` (Extensive — weekly test generation)
```javascript
export async function generateWeeklyTest(formData) {
  // ✅ Week bounds calculation (Mon-Sun)
  // ✅ Topic discovery from last 7 days of learning records
  // ✅ Fallback to older records if no recent topics
  // ✅ Round-robin across topics for coverage
  // ✅ Easy questions first (sorted by difficulty)
  // ✅ Marks entry per subject
  // ⚠️ `weekBounds`: Sunday calculation may vary by locale
  // ⚠️ Topic selection: prefers last 7 days but may miss topics not recently assessed
  // ⚠️ Round-robin may produce imbalanced topic distribution
  // ⚠️ No deduplication of questions already in another weekly test
  // ⚠️ `markWeeklyTest`: assumes formData has `subject_ids` comma-separated — fragile
  // ⚠️ `markWeeklyTest`: no validation that marked subjects match test subjects
}
```
**Strengths:** Well-designed round-robin coverage, difficulty ordering, per-subject marking.

### `app/(app)/students/[id]/learning-actions.js`
```javascript
export async function recordLearning(studentId, subjectId, formData) {
  // ✅ Topic status advancement logic
  // ✅ Teacher override capability
  // ✅ Questions completed/total validation
  // ✅ Student topic progress tracking (attempts increment)
  // ✅ Observation/note collection on assessed status
  // ⚠� `next_topic_id` logic: teacher override takes precedence, but auto-advance only on "learned"
  // ✅ Deletion recomputes progress from remaining records
  // ✅ ASSESSED status check for progress tracking
}
```
**Strengths:** Comprehensive progress tracking with proper recomputation on deletion.

---

## 3. PDF Generation Review

### `lib/pdfLayout.js`
- **Page:** A4 at 96dpi (794 × 1123)
- **Padding:** 48px top/bottom
- **Footer:** 34px
- **Headers:** First page 250px, subsequent 56px
- **Estimation:** `estimateHeight` uses character-per-line ratio (55 chars) + type-specific padding
- **Greedy packing:** Pages filled sequentially, new page when overflow

**Strengths:** Reasonable height estimation, deliberate generosity to prevent overflow.

### `components/PdfSheet.js`
- **Supports types:** fill_blank, write, mcq, odd_one_out, match, trace, count
- **Answer key mode:** Distinct title ("Answer Key (Teacher Copy)")
- **Student metadata:** Name, class, subject, date, topic
- **Instructions header** on first page only

**Issues:**
- `Question` component: `fill_blank` answer display uses `<b>` underline — may not render well in all PDF viewers
- `trace` type: repeats text 3 times with dashed line — may produce very tall questions
- `odd_one_out`: answer highlighting with `#ddd` background may print poorly (light gray on white)
- No header on non-first pages except "CHINMAY CLASSES" stamp
- `row` helper: fixed grid of 2 columns may overflow on narrow questions

**Improvement:** Add responsive row layout, improve answer blank rendering, add preview mode.

---

## 4. Security Review

### Row Level Security
- **All 14 tables** have `enable row level security = true`
- **All tables** have policy: `for all to authenticated using (true) with check (true)`
- **Consequence:** Any authenticated user can READ/WRITE any table

**Risk:** This is a teacher-only application, but the policy is overly permissive. If student data leaks, any authenticated user can modify all records.

**Recommendation:** Implement proper RLS policies that restrict:
- Students can only own/see their own records
- Teachers can see all but only modify what they own
- Schools should filter data by school_id

### Attendance Table (migration 004)
- **RLS added:** `enable row level security;` + `create policy "teacher_all"`
- **Same permissive pattern** as other tables

### Payment Tables (migration 004)
- **RLS added** with same permissive policy

**Recommendation:** Refactor RLS to use `school_id` or `teacher_id` based filtering where possible.

---

## 5. Feature Gaps & Improvement Opportunities

### 5.1 Student Dashboard / Report
- **Missing:** No student report page visible in routes
- **Suggestion:** Create `/students/[id]/report` that shows:
  - Topic progress breakdown
  - Learning records timeline
  - Weekly test scores
  - Attendance summary

### 5.2 Topic Progression Per Student
- **Current:** Class-progress records next_topic_id uniformly
- **Improvement:** Each student should have individualized next topic based on their learned topics
- **File:** `app/(app)/class-progress/actions.js` line 35

### 5.3 Attendance-Tied Learning Records
- **Current:** `daily_learning_records` has no linkage to attendance
- **Improvement:** When marking attendance present, optionally create learning record, or vice versa
- **Files:** `attendance/actions.js`, `learning-actions.js`

### 5.4 Worksheet Difficulty & Mode Filtering
- **Current:** `mode` and `difficulty` columns added in migration 003 but may not be used consistently
- **Improvement:** Use these to filter which questions appear in weekly tests, control PDF generation

### 5.5 Hindi Topic Gaps
- **Observation:** Hindi topics only go up to Class 3 (id=3) in seed data
- **Improvement:** Add Hindi topics for Classes 4-10, or mark as "add via app UI"

### 5.6 Question Bank Source Tracking
- **Current:** `question_bank.source` defaults to `'ai'` when worksheets are approved
- **Issue:** If teacher-created questions are imported, source is incorrectly set to "ai"
- **Fix:** Pass through original source from worksheet_questions

### 5.7 Weekly Test Subject Selection
- **Current:** `markWeeklyTest` splits `subject_ids` by comma from form input
- **Fragile:** No validation that these match the test's actual subjects
- **Improvement:** Pass subject IDs through test record or derive from test's worksheet

### 5.8 Date/Time Handling
- **IST usage:** `todayIST()`, `daysAgoIST()`, `isSundayIST()` all use `Asia/Kolkata` timezone
- **Consistency:** Good — all date functions use the same timezone
- **Observation:** `weekStart` in `report.js` uses UTC operations then slices — verify no DST edge cases

---

## 6. Code Quality Issues

### 6.1 Inconsistent Error Handling
- Some functions redirect with error messages
- Some return `{ error: "..." }` objects
- Some throw errors that propagate to caller
- **Standardization:** Consider consistent error return pattern

### 6.2 Missing Type Safety
- No TypeScript in the project (plain JavaScript)
- FormData parsing relies on `String()`/ `Number()` conversions
- **Suggestion:** Consider migrating to TypeScript for better maintainability

### 6.3 Hard-coded Limits
- Weekly test count: `Math.min(20, Math.max(5, ...))` — 5-20 range
- Question limit: `limit(300)` in weekly test generation
- **Suggestion:** Make these configurable via environment variables or UI

### 6.4 Duplicate Prevention
- `on conflict (class_id, subject_id, name) do nothing` in seed migrations
- Worksheet unique: `unique (worksheet_id, position)`
- **Suggestion:** Add more unique constraints where appropriate (e.g., daily_learning_records should have date+topic+student combination)

### 6.5 PDF Path Validation
- `approveWithPdf` checks `pdfPath.startsWith(student_id + "/")`
- **Risk:** Path traversal if student_id is user-controlled
- **Fix:** Validate path format more rigorously

---

## 7. Summary of Priority Improvements

| Priority | Area | Suggestion | Effort |
|----------|------|------------|--------|
| **High** | RLS Policies | Replace permissive `teacher_all` with school/class-specific policies | Medium |
| **High** | Student Reports | Create `/students/[id]/report` page with progress breakdown | High |
| **Medium** | Class Progress | Per-student next_topic_id instead of uniform assignment | Low |
| **Medium** | Weekly Test | Add deduplication of already-generated questions | Medium |
| **Medium** | PDF Generation | Improve layout, add preview, fix answer blank rendering | Medium |
| **Low** | Type Safety | Migrate to TypeScript | High |
| **Low** | Configurable Limits | Make test count/difficulty thresholds configurable | Low |
| **Low** | Hindi Topics | Seed remaining class levels | Low |

---

## 8. Conclusion

The Chinmay Classes application has a solid foundation with comprehensive Supabase schema covering attendance, learning tracking, worksheets, and weekly assessments. The core CRUD operations are well-implemented with proper validation.

**Key strengths:**
- Well-structured schema with proper referential integrity
- Thoughtful weekly test generation with round-robin coverage
- Comprehensive progress tracking with recomputation on deletion
- Consistent IST timezone handling
- Good PDF generation foundation

**Areas needing attention:**
- Row Level Security is overly permissive — needs school/class filtering
- Student progress tracking could be more individualized
- Missing student report/dashboard functionality
- Some code paths have edge case issues (duplicate records, path validation)
- Feature gaps in Hindi topics for higher classes and report generation

The application is functional and well-suited for its intended purpose of managing tutoring class records, but several improvements would enhance usability, security, and data quality.
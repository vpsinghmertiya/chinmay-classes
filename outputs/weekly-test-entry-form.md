# Weekly Test Entry Form Design

## Purpose
Simple form for teachers to enter weekly test marks per subject — no AI, no question generation. Teacher types obtained/total per subject, system calculates % and verdict.

## Form Structure

### Header
```
Weekly Test Marks — {studentName} · Week {week_start} → {week_end}
```

### Tabs/Sections

#### 1. Attendance & Topics (read-only, auto-populated)
```
Attendance this week: {attendance%} ({present}/{total} classes)

Topics studied this week:
  Day 1: {topic1_name} · {topic2_name}  (if any)
  Day 2: {topic1_name} · {topic2_name}
  Day 3: ...
  Day 4: ...
  Day 5: ...
  Day 6: ...
  Day 7: ...
```
*Source: daily_learning_records for the week, grouped by date*

#### 2. Class Test Marks (read-only, from existing class tests)
```
Class test marks this week:
  - {subjectName}: {obtained}/{total} ({percent}%)
  - {subjectName}: {obtained}/{total} ({percent}%)
```
*Source: class_test_marks for the current week's class test*

#### 3. Weekly Test Marks Entry (main form)
```
Enter weekly test marks per subject:

{subject1Name}
  Obtained: [__]   Out of: [__]   (default: total = number of questions in this subject from the test)
  
{subject2Name}
  Obtained: [__]   Out of: [__]

{subject3Name}
  Obtained: [__]   Out of: [__]

...

{feedback}
  Your feedback: [ multi-line text area ]
  
Calculate →  (button)
```

### Form Behavior

**On "Calculate" click:**
- For each subject with obtained + total entered:
  - Calculate % = round(100 * obtained / total)
  - Compare to last week's % for same subject (if available)
  - Show change: "▲ 12% improved" or "▼ 5% dipped" or "— baseline" (first week)
- Generate verdict using rule-based engine:
  - If any subject improved ≥15 points → "Great improvement in [subject] this week — keep practicing similar problems"
  - If any subject declined ≥5 points → "[subject] needs a little extra practice — focus on [specific area]"
  - If all subjects stable or improving → "Good consistent progress across all subjects this week"
  - If any subject below 40% → "Focus on [subject] — additional practice recommended"
- Display verdict prominently above the form

### Verdict Rules (rule-based, NO AI)

```
IF (any subject % changed ≥ +15) → "Great improvement in [subject] this week — keep practicing similar problems"
ELSE IF (any subject % changed ≤ -5) → "[subject] needs a little extra practice — focus on [specific area]"
ELSE IF (all subjects % stable or improving) → "Good consistent progress across all subjects this week"
ELSE IF (any subject % < 40) → "Focus on [subject] — additional practice recommended"
ELSE → "Good progress this week — maintain current effort"
```

### Example Output After Entry

```
Weekly Test Marks — Rajesh · Week 12/9 → 12/15

Attendance this week: 92% (22/25 classes)

Topics studied this week:
  Mon: Fractions · Grammar
  Tue: Geometry · Comprehension
  Wed: Decimals · Vocabulary
  Thu: Algebra · Writing
  Fri: Review · Test

Class test marks this week:
  Maths: 18/20 (90%)
  English: 15/20 (75%)

Enter weekly test marks per subject:
  Maths
    Obtained: 15   Out of: 20    (75%)
  English
    Obtained: 12   Out of: 20    (60%)

  Your feedback: Student showed energy in maths word problems but rushed through English comprehension.

  ▼ 15% dip in Maths this week — focus on showing work step-by-step
  ▲ 10% improvement in English — great reading progress!

  (Verdict: Good consistent progress across all subjects this week — maintain current effort)
```

### Technical Notes

**Data Flow:**
```
Teacher → enters obtained/total per subject → form submits →
supabase.from("test_results").upsert({weekly_test_id, subject_id, marks_obtained, marks_total}) →
revalidatePath → show calculated % + change + verdict
```

**Required Database Fields (already exist or minimal add):**
- `test_results` table already has: marks_obtained, marks_total, subject_id, weekly_test_id ✅
- Need: weekly_test_id linking weekly tests to results ✅ (already in schema)
- `daily_learning_records` has: record_date, topic_id, status ✅ (for topics + attendance)
- `weekly_tests` has: week_start, week_end, student_id ✅

**No new tables needed.** The existing infrastructure handles it.

### Simplified Version (Minimum Viable)

If you want to start even simpler:

**Screen 1:** Just the form
```
Enter weekly test marks:
  Maths: [15/20]
  English: [12/20]
  Hindi: [10/20]

Feedback: [text area]

Show verdict ▼
```

**Screen 2:** Attendance + topics from last 7 days (static list, teacher confirms)

That's it. No questions, no AI, just marks entry + calculations.

## My Recommendation

Start with the **Simplified Version** for 2 weeks, then add the full Attendance + Topics section. You can always expand later. The core value is: teacher enters numbers → system shows % + change + verdict. Everything else is bonus.

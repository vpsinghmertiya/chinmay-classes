# Weekly & Monthly Report Audit Summary

## Current State Analysis

**What Works Today:**
- **Class Tests**: Fully working — one paper per class+subject, AI-reused or blank, one session for whole class, marks entered per student
- **Weekly Tests**: Currently per-student, broken because depends on worksheet generation → question bank → AI questions
- **Student Reports**: Exist but need data — shows topics, progress, weekly test results, class test marks

**What Breaks the Weekly Test Chain:**
1. Worksheet generation requires approved questions in question_bank
2. Questions come from AI (Gemini) — latency issues, unreliable
3. Tests are per-student — 30 students = 30 generations + 30 markings weekly
4. No clear path when question bank is empty

## Your Ideal System

Based on your description, here's what you actually need:

### 1. Core Philosophy
- **Weekly Tests = Result recording, not question generation**
- Teacher enters topics by hand each day (already done)
- Teacher enters total + marks received per subject (like Class Tests, which you already use)
- No AI dependency — always works

### 2. Three Data Types Collected Per Student/Week

| Field | Source | Purpose |
|-------|--------|---------|
| Attendance | Teacher entry | Who was present |
| Topics studied | Teacher entry daily | What was covered each day |
| Class test marks | Existing Class Tests system | Marks per subject from group test |
| Weekly test marks | New — marks you enter | Marks per subject from weekly assessment |
| Feedback | Teacher entry | Your observation/comment |

### 3. Two Report Types

**A. Weekly Report** — end-of-week snapshot
- Attendance % this week
- Topics studied list (one row per day, with topic name)
- Class test marks (from any class test this week)
- Weekly test marks (from weekly test you entered)
- % change vs last week (first week = baseline, no change shown)
- Subject-wise growth: comparison of weekly test % vs class test % per subject
- Your feedback text
- **Final verdict**: Simple rule-based, e.g.:
  - If Maths improved 15+ points → "Great improvement in Maths this week — keep practicing similar problems"
  - If English dipped 5 points → "English needs a little extra practice with reading comprehension"
  - If all subjects stable → "Good consistent progress across all subjects"
  - If any subject failed → "Focus on [subject] — additional practice recommended"

**B. Monthly Report** — end-of-month aggregation
- Cumulative attendance % for month
- All topics studied that month (deduplicated)
- All class test marks entered that month
- All weekly test marks entered that month
- Month-over-month % change per subject
- Trends (improving/stable/declining)
- Consolidated feedback
- **Final verdict**: Same rule-based engine but aggregated across 4 weeks

### 4. Data Flow (No AI Required)

```
Daily:
  • Teacher enters topic + attendance for each class

Weekly (Friday or Monday):
  • Teacher selects week → system shows:
    - Topics studied each day (from daily_learning_records)
    - Attendance % 
    - Any class test marks from this week
    - Weekly test entry form: subject + obtained/total (manual entry)
  • Teacher enters: obtained marks per subject + feedback
  • System auto-calculates:
    - % per subject
    - Change from last week (if available)
    - Subject-wise growth indicator
    - Verdict text (rule-based)

Monthly (last day of month):
  • System aggregates 4 weekly reports
  - Shows month view
  - Calculates month-over-month change
  - Generates consolidated verdict
```

### 5. Implementation Priority (What to Build First)

**Phase 1 — Weekly Report (First 2 weeks)**
- Add `weekly_tests` marks entry: simple form per subject (obtained/total) ✅ already has weekly_tests table
- Add weekly report page: attendance, topics, class test marks, weekly test marks, %, change, verdict
- Keep it manual — teacher types numbers, system calculates everything
- No AI anywhere

**Phase 2 — Monthly Report (End of first month)**
- Aggregate 4 weekly reports into month view
- Month-over-month comparison
- Consolidated feedback

**Phase 3 — Polish**
- Print/PDF export for both report types
- Save/reload between sessions
- Better verdict wording (ask you for templates)

### 6. Database Changes Needed

The infrastructure mostly exists:

- `weekly_tests` table ✅ (student_id, week_start, week_end, status)
- `test_results` ✅ (marks_obtained, marks_total, subject_id)
- `daily_learning_records` ✅ (record_date, topic_id, status)
- `student_topic_progress` ✅ (status per topic)
- `class_test_marks` ✅ (exists for class tests)
- **New**: `weekly_report_weeks` or similar to track weekly snapshots (optional — can compute from daily records)
- **New**: Report type flag (weekly vs monthly) on the report page

**Actually minimal changes:**
- Weekly test marking page already exists (`tests/[id]/mark/page.js`) — just add subject entry form
- Student report page already exists — add weekly test + monthly view tabs
- Need: weekly test entry form (subject_id + obtained + total) + verdict rules

### 7. What NOT to Build

- ❌ AI question generation (your question bank isn't working, and you prefer manual)
- ❌ Auto topic detection (you enter topics manually — honor that)
- ❌ Complex spaced-repetition algorithms (keep it simple: daily entry → weekly total)
- ❌ Automatic change calculation before 2 weeks of data (show "baseline" first week)

### 8. Quick Start Checklist

- [ ] Add weekly test marks entry to marking form (subject + obtained/total)
- [ ] Build weekly report page with: attendance, topics, class test marks, weekly test marks, % per subject, change from last week (if available), verdict rules, feedback
- [ ] Add monthly report aggregation (after 4 weeks of weekly data)
- [ ] Create two report type tabs: "Weekly" and "Monthly"
- [ ] Test with 1 student first, then expand
- [ ] Print/PDF both report types

## Bottom Line

**Build the Weekly Report first** — it's pure data entry + calculations + rule-based verdicts, zero AI. Your "enter total + marks received" approach is the exact right model. Once that's stable and you have 4 weeks of data, add the Monthly Report. This gives you immediate value (parents can see weekly progress) with zero risk of the AI breakage you've been experiencing.

The key insight: **stop trying to make the app generate questions. Make it record what you're already doing on paper, and calculate the rest.** That's robust, instant, and actually useful for your tuition business.

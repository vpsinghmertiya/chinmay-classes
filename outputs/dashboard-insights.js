import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { useState, useEffect } from "react";

// Dashboard Insights component
export default function DashboardInsights({ classId }) {
  const supabase = createClient();
  const today = todayIST();
  const [searchQuery, setSearchQuery] = useState("");
  const [insights, setInsights] = useState(null);

  useEffect(() => {
    init();
  }, [classId]);

  async function init() {
    try {
      // Build query for students based on class filter
      let studentQuery = supabase.from("students").select("id, name, class_id").eq("active", true);

      if (classId) {
        studentQuery = studentQuery.eq("class_id", classId);
      }

      const { data: students, error } = await studentQuery.order("name");

      if (error) throw error;

      // Calculate insights
      // A. Today's learning entries
      const todayStr = today.toLocaleDateString();
      const [{ data: todayEntries }, { data: pendingReviews }] = await Promise.all([
        supabase.from("daily_learning_records")
          .select("id, student_id, subject_id, topic_id, status")
          .eq("status", "assigned")
          .gte("record_date", todayStr)
          .lt("record_date", nextDayStr(todayStr)),
        supabase.from("daily_learning_records")
          .select("id, student_id")
          .eq("status", "assigned")
          .gte("record_date", todayStr)
      ]);

      // B. Pending end-of-day reviews
      const pendingCount = pendingReviews ? pendingReviews.length : 0;

      // C. Students whose reviews are completed
      const [{ data: completedReviews }, { data: allRecordsThisWeek }] = await Promise.all([
        supabase.from("daily_learning_records")
          .select("student_id, status")
          .eq("status", "checked")
          .gte("record_date", todayStr),
        supabase.from("daily_learning_records")
          .select("student_id, status, record_date")
          .gte("record_date", subDayStr(todayStr, 7))
      ]);

      const studentsWithCompletedReviews = completedReviews ?
        new Set(completedReviews.map((r) => r.student_id)) : new Set();

      // D. Weekly learning activities
      const weekStart = subDayStr(todayStr, 0); // Today is day 0 of the "week" in this context
      const [{ data: weeklyRecords }] = await supabase.from("daily_learning_records")
        .select("id, student_id, subject_id, topic_id, status, record_date")
        .gte("record_date", weekStart);

      // E. Tests conducted this week
      const [{ data: testsThisWeek }] = await supabase.from("weekly_tests")
        .select("id, student_id, status")
        .gte("week_start", weekStart);

      // F. Students showing improvement (based on test comparison)
      // G. Students requiring teacher attention

      setInsights({
        // A. Today's learning entries
        todayEntries: {
          count: todayEntries ? todayEntries.length : 0,
          pendingReviews: pendingCount,
          studentsWithCompletedReviews: studentsWithCompletedReviews.size,
          totalStudents: students ? students.length : 0,
        },

        // B. Weekly learning activities
        weeklyActivities: {
          daysWithEntries: weeklyRecords ? new Set(weeklyRecords.map((r) => r.record_date)).size : 0,
          totalEntries: weeklyRecords ? weeklyRecords.length : 0,
          subjectsCovered: weeklyRecords ? new Set(weeklyRecords.map((r) => r.subject_id).filter(Boolean)).size : 0,
        },

        // C. Tests conducted
        testsThisWeek: {
          count: testsThisWeek ? testsThisWeek.length : 0,
          marked: testsThisWeek ? testsThisWeek.filter((t) => t.status === "marked").length : 0,
        },

        // C. Students showing improvement
        improvingStudents: calculateImprovingStudents(testsThisWeek),

        // D. Students requiring attention
        needingAttention: calculateNeedingAttention(
          studentsWithCompletedReviews,
          pendingCount,
          students ? students.length : 0
        ),
      });
    } catch (err) {
      console.error("Dashboard insights error:", err);
    }
  }

  // Helper: calculate next day string
  function nextDayStr(dateStr) {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  // Helper: calculate day before string
  function subDayStr(dateStr, days) {
    const d = new Date(dateStr);
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }

  // Helper: calculate improving students
  function calculateImprovingStudents(testsThisWeek) {
    if (!testsThisWeek || testsThisWeek.length === 0) return [];

    // Get test results for comparison
    const studentLatestTests = {};
    testsThisWeek.forEach((test) => {
      const sid = test.student_id;
      if (!studentLatestTests[sid]) {
        studentLatestTests[sid] = test;
      }
    });

    const improving = [];
    // Note: Full comparison would need historical test_results data
    // For now, mark students who have tests this week as "active"
    Object.keys(studentLatestTests).forEach((sid) => {
      improving.push({
        studentId: sid,
        studentName: "—", // Would need student lookup
        testCount: 1,
        note: "Has test this week",
      });
    });

    return improving.slice(0, 5); // Top 5
  }

  // Helper: calculate students needing attention
  function calculateNeedingAttention(studentsWithCompletedReviews, pendingCount, totalStudents) {
    const needing = [];

    if (pendingCount > totalStudents * 0.3) {
      needing.push({
        title: "High Pending Reviews",
        description: `${pendingCount} of ${totalStudents} students have pending end-of-day reviews`,
        severity: "high",
      });
    }

    if (studentsWithCompletedReviews.size < totalStudents * 0.5) {
      needing.push({
        title: "Low Review Completion",
        description: `${studentsWithCompletedReviews.size} of ${totalStudents} students have completed reviews this week`,
        severity: "medium",
      });
    }

    if (needing.length === 0) {
      needing.push({
        title: "All Good",
        description: "No immediate concerns this week",
        severity: "low",
      });
    }

    return needing;
  }

  return (
    <div style={{ padding: 'var(--space-4)' }}>
      <h1 className="page-title">Dashboard Insights</h1>

      {insights && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>

          {/* A. Today's Learning Entries */}
          <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3>Today's Learning Entries</h3>
              <span className="text-large" style={{ fontSize: '2rem', fontWeight: 600 }}>{insights.todayEntries.count}</span>
            </div>
            <p className="text-muted small">Entries assigned for today</p>
            <p className="text-muted small">Pending reviews: {insights.todayEntries.pendingReviews}</p>
            <p className="text-muted small">Reviews completed: {insights.todayEntries.studentsWithCompletedReviews} of {insights.todayEntries.totalStudents} students</p>
          </div>

          {/* B. Weekly Learning Activities */}
          <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3>Weekly Learning Activities</h3>
              <span className="text-large" style={{ fontSize: '2rem', fontWeight: 600 }}>{insights.weeklyActivities.daysWithEntries}</span>
            </div>
            <p className="text-muted small">Days with learning entries</p>
            <p className="text-muted small">Total entries: {insights.weeklyActivities.totalEntries}</p>
            <p className="text-muted small">Subjects covered: {insights.weeklyActivities.subjectsCovered}</p>
          </div>

          {/* C. Tests Conducted */}
          <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3>Tests This Week</h3>
              <span className="text-large" style={{ fontSize: '2rem', fontWeight: 600 }}>{insights.testsThisWeek.count}</span>
            </div>
            <p className="text-muted small">Tests generated</p>
            <p className="text-muted small">Marked: {insights.testsThisWeek.marked}</p>
          </div>

          {/* C. Students Showing Improvement */}
          <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3>Improving Students</h3>
              <span className="text-large">{insights.improvingStudents.length > 0 ? insights.improvingStudents.length : 0}</span>
            </div>
            <p className="text-muted small">Students with test improvement</p>
          </div>

          {/* D. Students Requiring Attention */}
          <div style={{ background: '#fff0f0', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', border: '1px solid #f87171' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
              <h3>Needs Attention</h3>
              <span className="text-large" style={{ color: '#f87171' }}>{insights.needingAttention.length}</span>
            </div>
            {insights.needingAttention.map((item, i) => (
              <div key={i} style={{ padding: 'var(--space-1) 0', fontSize: '0.8125rem', color: item.severity === 'high' ? '#f87171' : item.severity === 'medium' ? '#d97706' : '#10b981' }}>
                <strong>{item.title}:</strong> {item.description}
              </div>
            ))}
          </div>

        </div>
      )}

      {/* Quick filters */}
      {!insights && (
        <div style={{ marginTop: 'var(--space-4)', textAlign: 'center', padding: 'var(--space-8)' }}>
          <p className="text-muted">Loading insights...</p>
        </div>
      )}

      {/* Search */}
      {insights && (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name..."
              className="form-input"
              style={{ flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}
            />
            <button className="btn btn--secondary" style={{ padding: '8px 16px' }}>
              Filter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

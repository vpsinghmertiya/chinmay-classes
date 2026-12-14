import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteStudent } from "../actions";
import { addObservation } from "./learning-actions";
import SubjectCard from "@/components/SubjectCard";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { monthStatus, lastMonths, nextMonthStart, FEE_LABEL, FEE_COLOR, rupee, monthName } from "@/lib/fees";

// Generate weekly report for a student and week
export async function generateWeeklyReport(studentId, weekStart, weekEnd) {
  const supabase = createClient();

  // Calculate week start/end in IST
  const weekStartIST = daysAgoIST((new Date(weekEnd)).toISOString().slice(0, 10)) === todayIST() ?
    weekStart : weekStart;

  // Fetch all the data needed for the report

  // A. LEARNING ACTIVITIES
  const [{ data: dailyRecords }, { data: allObservations }] = await Promise.all([
    supabase.from("daily_learning_records")
      .select("*")
      .eq("student_id", studentId)
      .gte("record_date", weekStart)
      .lt("record_date", weekEnd),
    supabase.from("teacher_observations")
      .select("*")
      .eq("student_id", studentId)
      .gte("created_at", weekStart)
      .lt("created_at", weekEnd),
  ]);

  // B. TEST PERFORMANCE
  const [{ data: testResults }, { data: weeklyTests }] = await Promise.all([
    supabase.from("test_results")
      .select(`
        *,
        weekly_tests!inner(week_start, week_end, status),
        subjects!inner(name),
        topics!inner(name)
      `)
      .eq("student_id", studentId)
      .gte("created_at", weekStart)
      .lt("created_at", weekEnd),
    supabase.from("weekly_tests")
      .select("id, week_start, week_end, status")
      .eq("student_id", studentId)
      .gte("week_start", weekStart)
      .lt("week_end", weekEnd),
  ]);

  // C. LEARNING VERIFICATION SUMMARY
  // Count verification entries per day
  const verificationSummary = {};
  (allObservations || []).forEach((obs) => {
    const day = obs.created_at ? obs.created_at.slice(0, 10) : "—";
    if (!verificationSummary[day]) {
      verificationSummary[day] = { q1: 0, q2: 0, q3: 0, q4: 0, q5: 0, total: 0 };
    }
    if (obs.verification_answers) {
      const answers = obs.verification_answers;
      verificationSummary[day].q1 += answers.q1 === "Yes" ? 1 : 0;
      verificationSummary[day].q2 += answers.q2 === "Yes" ? 1 : 0;
      verificationSummary[day].q3 += answers.q3 === "Yes" ? 1 : 0;
      verificationSummary[day].q4 += answers.q4 === "Yes" ? 1 : 0;
      verificationSummary[day].q5 += answers.q5 === "Yes" ? 1 : 0;
      verificationSummary[day].total += 1;
    }
  });

  // C. TEST PERFORMANCE DETAILS
  const testPerformance = (testResults || []).map((result) => {
    const pct = result.marks_total > 0 ? Math.round((result.marks_obtained / result.marks_total) * 100) : 0;
    const perf = pct >= 80 ? "excellent" : pct >= 60 ? "good" : pct >= 40 ? "average" : "needs_improvement";

    // Find previous test for comparison
    let comparison = "—";
    const prevTests = (testResults || []).filter((r) =>
      r.id !== result.id &&
      new Date(r.created_at) < new Date(result.created_at)
    );
    if (prevTests.length > 0) {
      const prevPct = Math.round((prevTests[0].marks_obtained / prevTests[0].marks_total) * 100);
      const change = pct - prevPct;
      comparison = change >= 5 ? "↑ improved" : change <= -5 ? "↓ declined" : "≈ same";
    }

    return {
      id: result.id,
      testName: result.weekly_tests?.week_start ?
        `Weekly Test (${new Date(result.weekly_tests.week_start).toLocaleDateString()}-${new Date(result.weekly_tests.week_end).toLocaleDateString()}` : "—",
      subject: result.subjects?.name || "—",
      topic: result.topics?.name || "—",
      marksObtained: result.marks_obtained,
      marksTotal: result.marks_total,
      percentage: pct,
      performance,
      comparison: comparison || "—",
    };
  });

  // D. AGGREGATE STATISTICS
  const totalDaysWithEntries = new Set(
    (dailyRecords || []).map((r) => r.record_date)
  ).size;

  const subjectsCovered = new Set(
    (dailyRecords || []).map((r) => r.subject_id).filter(Boolean)
  ).size;

  const topicsCovered = new Set(
    (dailyRecords || []).map((r) => r.topic_id).filter(Boolean)
  ).size;

  const testsTaken = (testResults || []).length;
  const averagePct = testResults.length > 0 ?
    Math.round((testResults.reduce((sum, r) => sum + (r.marks_obtained / r.marks_total || 0), 0) / testResults.length) * 100) : 0;

  // STRENGTHS AND AREAS REQUIRING ATTENTION (from actual data)
  const strengths = [];
  const areasAttention = [];

  // Analyze daily learning completion
  const completedEntries = (dailyRecords || []).filter((r) => r.status === "checked" || r.status === "learned").length;
  const totalEntries = dailyRecords ? dailyRecords.length : 0;
  if (totalEntries > 0) {
    const completionRate = Math.round((completedEntries / totalEntries) * 100);
    if (completionRate >= 80) {
      strengths.push(`High learning completion rate (${completionRate}%)`);
    } else if (completionRate >= 50) {
      areasAttention.push(`Learning completion rate could improve (${completionRate}%)`);
    } else {
      areasAttention.push(`Low learning completion rate (${completionRate}%) - needs attention`);
    }
  }

  // Analyze test performance trend
  if (testPerformance.length > 0) {
    const latestTest = testPerformance[0];
    if (latestTest.performance === "excellent") {
      strengths.push(`Excellent test performance (${latestTest.percentage}%)`);
    } else if (latestTest.performance === "good") {
      strengths.push(`Good test performance (${latestTest.percentage}%)`);
    } else if (latestTest.performance === "average") {
      // No automatic mastery claims
    } else {
      areasAttention.push(`Test performance needs attention (${latestTest.percentage}%)`);
    }
  }

  // Analyze verification completion
  const daysWithVerification = Object.keys(verificationSummary).length;
  const totalDays = weekEnd ? Math.ceil((new Date(weekEnd - 1) - new Date(weekStart)) / 86400000) : 7;
  if (daysWithVerification > 0 && daysWithVerification >= totalDays * 0.7) {
    strengths.push(`Consistent end-of-day reviews (${daysWithVerification} of ${totalDays} days)`);
  } else if (daysWithVerification > 0) {
    areasAttention.push(`Some end-of-day reviews pending (${daysWithVerification} of ${totalDays} days)`);
  }

  return {
    // A. LEARNING ACTIVITIES
    learningActivities: {
      totalDaysWithEntries,
      subjectsCovered,
      topicsCovered,
      dailyEntries: dailyRecords || [],
      days: {
        weekStart,
        weekEnd,
        totalDays: totalDays || 7,
      },
    },

    // B. LEARNING VERIFICATION
    learningVerification: {
      summary: verificationSummary,
      daysWithVerification: Object.keys(verificationSummary).length,
      totalDays: totalDays || 7,
    },

    // C. TEST PERFORMANCE
    testPerformance: {
      results: testPerformance,
      averagePercentage: averagePct,
      testsTaken,
    },

    // D. TEACHER OBSERVATION DATA (raw, not fabricated)
    teacherObservationData: {
      allObservations: allObservations || [],
      verificationSummary,
    },

    // Raw data for reference
    rawData: {
      dailyRecords,
      testResults,
      weeklyTests,
    },
  };
}

// Render the weekly report page
export default function WeeklyReportPage({ studentId, weekStart, weekEnd }) {
  const supabase = createClient();

  // Fetch student info
  const { data: student } = await supabase.from("students").select("*, classes(name), schools(name)").eq("id", studentId).maybeSingle();

  // Generate report data
  const reportData = await generateWeeklyReport(studentId, weekStart, weekEnd);

  const formatPct = (num) => num ? `${num}%` : "—";
  const formatDate = (dateStr) => dateStr ? new Date(dateStr).toLocaleDateString() : "—";

  // Calculate strengths and areas from the data
  const strengths = [];
  const areasAttention = [];

  // From learning activities
  const { learningActivities, testPerformance, learningVerification, teacherObservationData } = reportData;
  const { dailyEntries, totalDays } = learningActivities;
  const { averagePercentage, testsTaken } = testPerformance;
  const { summary: verificationSummary, daysWithVerification } = learningVerification;

  // Learning completion analysis
  const completedEntries = (dailyEntries || []).filter((r) => r.status === "checked" || r.status === "learned").length;
  const totalEntries = dailyEntries ? dailyEntries.length : 0;
  if (totalEntries > 0) {
    const completionRate = Math.round((completedEntries / totalEntries) * 100);
    if (completionRate >= 80) {
      strengths.push(`High learning completion rate (${completionRate}%)`);
    } else if (completionRate >= 50) {
      // No automatic claim, just note
    } else {
      areasAttention.push(`Low learning completion rate (${completionRate}%)`);
    }
  }

  // Test performance
  if (testPerformance && testPerformance.length > 0) {
    const latestTest = testPerformance[0];
    if (latestTest.performance === "excellent") {
      strengths.push(`Excellent test performance (${latestTest.percentage}%)`);
    } else if (latestTest.performance === "good") {
      strengths.push(`Good test performance (${latestTest.percentage}%)`);
    }
    // No automatic "needs improvement" claims without teacher input
  }

  // Verification consistency
  if (daysWithVerification > 0 && totalDays && daysWithVerification >= (totalDays || 7) * 0.7) {
    strengths.push(`Consistent end-of-day reviews (${daysWithVerification} of ${totalDays || 7} days)`);
  } else if (daysWithVerification > 0 && totalDays) {
    areasAttention.push(`Some end-of-day reviews pending (${daysWithVerification} of ${totalDays || 7} days)`);
  }

  // If no strengths identified, add a neutral note
  if (strengths.length === 0) {
    strengths.push(`Weekly report generated for ${student?.name || "student"}`);
  }

  return (
    <div style={{ padding: 'var(--space-4)' }}>
      <h1 className="page-title">Weekly Progress Report</h1>

      {student && (
        <div style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
            <div>
              <p className="text-muted">Student: {student.name}</p>
              <p className="text-muted">Class: {student.classes?.name}</p>
              <p className="text-muted">Week: {formatDate(weekStart)} - {formatDate(weekEnd)}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p className="text-large" style={{ fontSize: '2rem', fontWeight: 600, margin: 0 }}>
                {formatPct(averagePercentage)}
              </p>
              <p className="text-muted-small" style={{ fontSize: '0.75rem', margin: 'var(--space-1) 0 0 0' }}>
                Average Percentage
              </p>
            </div>
          </div>
        </div>
      )}

      {/* A. LEARNING ACTIVITIES */}
      <div className="card" style={{ marginTop: 'var(--space-4)' }}>
        <div className="card-header">
          <h2 className="card-title">A. Learning Activities</h2>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <div>
            <p className="text-muted small">Days with learning entries: {learningActivities.learningActivities.totalDaysWithEntries}</p>
            <p className="text-muted small">Subjects covered: {learningActivities.learningActivities.subjectsCovered}</p>
            <p className="text-muted small">Topics covered: {learningActivities.learningActivities.topicsCovered}</p>
          </div>
          <div>
            <p className="text-muted small">Tests taken: {learningActivities.testPerformance.testsTaken}</p>
            <p className="text-muted small">Average percentage: {formatPct(learningActivities.testPerformance.averagePercentage)}</p>
          </div>
        </div>

        <details open style={{ marginTop: 'var(--space-3)' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 500 }}">Daily Learning Entries</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {(dailyEntries || []).slice(0, 7).map((entry) => (
              <div key={entry.id} style={{ padding: 'var(--space-2)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                <p style={{ margin: 'var(--space-1) 0', fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{entry.topic?.name || "—"}</span>
                  <span>{entry.status || "—"}</span>
                </p>
                <p style={{ margin: 'var(--space-1) 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  {entry.planned_activity ? `Planned: ${entry.planned_activity.slice(0, 50)}` : "—"}
                </p>
              </div>
            ))}
            {(dailyEntries || []).length > 7 && (
              <p className="text-muted small">+ {dailyEntries.length - 7} more entries</p>
            )}
          </div>
        </details>
      </div>

      {/* B. LEARNING VERIFICATION */}
      <div className="card" style={{ marginTop: 'var(--space-4)' }}>
        <div className="card-header">
          <h2 className="card-title">B. Learning Verification</h2>
        </div>

        {learningVerification.daysWithVerification > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <p className="text-muted small">Days with end-of-day reviews: {learningVerification.daysWithVerification} of {learningVerification.totalDays}</p>

            {Object.entries(verificationSummary).slice(0, 5).map(([day, counts]) => (
              <div key={day} style={{ padding: 'var(--space-2)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                <p style={{ margin: 'var(--space-1) 0', fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{day}</span>
                  <span>{counts.total} reviews</span>
                </p>
                <div style={{ display: 'flex', gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
                  {["q1", "q2", "q3", "q4", "q5"].map((q) => {
                    const label = { q1: "Studied topic", q2: "Explained learning", q3: "Solved independently", q4: "Was attentive", q5: "Completed activities" }[q];
                    const answered = counts[q] || 0;
                    return (
                      <span key={q} style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '0.75rem' }}>
                        <input type="radio" disabled value="Yes" /> {label}: {answered}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {(learningVerification.daysWithVerification === 0 || learningVerification.daysWithVerification < (learningVerification.totalDays || 7) * 0.5) && (
          <p className="text-muted small" style={{ textAlign: 'center', padding: 'var(--space-4)' }}>
            <strong>Note:</strong> End-of-day reviews not consistently recorded. Encourage teacher to complete verification after each session.
          </p>
        )}
      </div>

      {/* C. TEST PERFORMANCE */}
      <div className="card" style={{ marginTop: 'var(--space-4)' }}>
        <div className="card-header">
          <h2 className="card-title">C. Test Performance</h2>
        </div>

        {testPerformance && testPerformance.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {testPerformance.map((test) => {
              const perfColor = test.performance === "excellent" ? "#10b981" : test.performance === "good" ? "#84cc16" : test.performance === "average" ? "#f59e0b" : "#f87171";
              const perfText = test.performance === "excellent" ? "Excellent" : test.performance === "good" ? "Good" : test.performance === "average" ? "Average" : "Needs Improvement";

              return (
                <div key={test.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: `1px solid ${perfColor}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-1)' }}>
                    <span>
                      <strong>{test.testName}</strong> - {test.subject}
                    </span>
                    <span style={{ fontWeight: 600, color: perfColor }}>{test.percentage}%</span>
                  </div>
                  <p style={{ margin: 'var(--space-1) 0', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    Topic: {test.topic} · Marks: {test.marksObtained}/{test.marksTotal}
                  </p>
                  <p style={{ margin: 'var(--space-1) 0', fontSize: '0.75rem', color: perfText ? `{perfText}` : "—" }}>
                    Comparison: {test.comparison}
                  </p>
                </div>
              );
            })}

            {testsTaken === 0 && (
              <p className="text-muted small" style={{ textAlign: 'center', padding: 'var(--space-2)' }}>
                No tests conducted this week
              </p>
            )}
          </div>
        )}

        {(!testPerformance || testPerformance.length === 0) && (
          <p className="text-muted small" style={{ textAlign: 'center', padding: 'var(--space-2)' }}>
            No tests conducted this week
          </p>
        )}
      </div>

      {/* D. TEACHER'S WEEKLY OBSERVATION */}
      <div className="card" style={{ marginTop: 'var(--space-4)' }}>
        <div className="card-header">
          <h2 className="card-title">D. Teacher's Weekly Observation</h2>
        </div>

        {/* Strengths - from actual data */}
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <p className="text-muted small">Strengths:</p>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', margin: 0, padding: 0 }}>
            {strengths.map((s, i) => (
              <li key={i} style={{ flex: 1, minWidth: '150px', fontSize: '0.875rem' }}>
                {s}
              </li>
            ))}
          </ul>
        </div>

        {/* Areas requiring attention - from actual data */}
        {areasAttention.length > 0 && (
          <div>
            <p className="text-muted small">Areas requiring attention:</p>
            <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', margin: 0, padding: 0 }}>
              {areasAttention.map((a, i) => (
                <li key={i} style={{ flex: 1, minWidth: '150px', fontSize: '0.875rem' }}>
                  {a}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Suggested next steps - based on data, not fabricated */}
        {areasAttention.length > 0 || strengths.length > 0 && (
          <div style={{ marginTop: 'var(--space-3)', padding: 'var(--space-3)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>
            <p className="text-muted small">Suggested next steps:</p>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', margin: 0, padding: 0 }}>
              {areasAttention.length > 0 && (
                <li>
                  {/* Address the specific areas identified */ leveraging the actual data }
                  {areasAttention[0] && (
                    <div style={{ fontSize: '0.8125rem', lineHeight: 1.4 }}>
                      {areasAttention[0]}
                    </div>
                  )}
                </li>
              )}
              {strengths.length > 0 && (
                <li>
                  {strengths[0]}
                </li>
              )}
            </ul>
          </div>
        )}

        {(!areasAttention || areasAttention.length === 0) && strengths.length === 0 && (
          <p className="text-muted small" style={{ textAlign: 'center', padding: 'var(--space-2)' }}>
            No specific observations for this week - continue current approach
          </p>
        )}
      </div>

      {/* NAVIGATION */}
      {weekStart && weekEnd && (
        <div style={{ marginTop: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <p className="text-muted small">
              {/* Previous week navigation */}
              {/* TODO: Implement previous/next week navigation */}
              Current week report
            </p>
            <span>Week {new Date(weekStart).getDate()}-{new Date(weekEnd - 1).getDate()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

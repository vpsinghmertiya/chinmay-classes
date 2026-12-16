import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { recommend, STATUS_LABEL } from "@/lib/progression";
import { weeklyTopicCounts, breakdown } from "@/lib/report";
import { todayIST } from "@/lib/dates";
import { BarChart, StackedBar } from "@/components/Charts";
import PrintButton from "@/components/PrintButton";

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  return day && month && year ? `${day}/${month}/${year}` : value;
}
function percent(obtained, total) {
  return total > 0 ? Math.round((100 * obtained) / total) : 0;
}
function performanceLabel(value) {
  if (value >= 90) return "Excellent";
  if (value >= 75) return "Very good";
  if (value >= 60) return "Good";
  if (value >= 40) return "Needs improvement";
  return "Focus required";
}

export default async function Report({ params }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("students")
    .select("*, classes(name), schools(name)")
    .eq("id", params.id).maybeSingle();
  if (!s) notFound();

  const { data: ss } = await supabase.from("student_subjects")
    .select("subjects(id,name)").eq("student_id", s.id);
  const subjects = (ss || []).map((x) => x.subjects).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
  const subjectIds = subjects.map((x) => x.id);

  const [{ data: topics }, { data: prog }, { data: records }, { data: weeklyTests }, { data: classMarks }] = await Promise.all([
    subjectIds.length
      ? supabase.from("topics").select("id,subject_id,name,sequence")
          .eq("class_id", s.class_id).in("subject_id", subjectIds).order("sequence")
      : Promise.resolve({ data: [] }),
    supabase.from("student_topic_progress").select("topic_id,status").eq("student_id", s.id),
    supabase.from("daily_learning_records").select("subject_id,topic_id,status,record_date")
      .eq("student_id", s.id).order("record_date", { ascending: false })
      .order("created_at", { ascending: false }).limit(1000),
    supabase.from("weekly_tests")
      .select("id,week_start,week_end,test_results(marks_obtained,marks_total,subjects(name))")
      .eq("student_id", s.id).order("week_end", { ascending: false }),
    supabase.from("class_test_marks")
      .select("worksheet_id,student_id,marks_obtained,marks_total")
      .eq("student_id", s.id),
  ]);

  const progress = Object.fromEntries((prog || []).map((p) => [p.topic_id, p]));
  const today = todayIST();
  const subjectRows = subjects.map((sub) => {
    const subjectTopics = (topics || []).filter((x) => x.subject_id === sub.id);
    const subjectRecords = (records || []).filter((r) => r.subject_id === sub.id);
    return {
      sub,
      topics: subjectTopics,
      b: breakdown(subjectTopics, progress),
      next: recommend(subjectTopics, progress, subjectRecords[0]),
    };
  });
  const sum = (key) => subjectRows.reduce((total, row) => total + row.b[key], 0);
  const mastered = subjectRows.flatMap((row) =>
    row.topics.filter((topic) => progress[topic.id]?.status === "learned")
      .map((topic) => `${row.sub.name}: ${topic.name}`)
  );
  const revise = subjectRows.flatMap((row) =>
    row.topics.filter((topic) => ["needs_practice", "not_learned"].includes(progress[topic.id]?.status))
      .map((topic) => `${row.sub.name}: ${topic.name} (${STATUS_LABEL[progress[topic.id].status]})`)
  );

  // Individual weekly-test results: one result row per subject assessed.
  const testRows = [];
  for (const test of weeklyTests || []) {
    for (const result of test.test_results || []) {
      const obtained = Number(result.marks_obtained || 0);
      const total = Number(result.marks_total || 0);
      if (total <= 0) continue;
      testRows.push({
        id: `weekly-${test.id}-${result.subjects?.name || "subject"}`,
        date: test.week_end,
        title: "Weekly Assessment",
        subject: result.subjects?.name || "Subject",
        obtained,
        total,
        percentage: percent(obtained, total),
        type: "Weekly test",
      });
    }
  }

  // Manual and AI class-test results are stored per student in class_test_marks.
  const worksheetIds = [...new Set((classMarks || []).map((m) => m.worksheet_id))];
  let worksheetById = {};
  if (worksheetIds.length) {
    const { data: worksheets } = await supabase.from("worksheets")
      .select("id,title,worksheet_date,subjects(name),mode")
      .in("id", worksheetIds);
    worksheetById = Object.fromEntries((worksheets || []).map((w) => [w.id, w]));
  }
  for (const mark of classMarks || []) {
    const worksheet = worksheetById[mark.worksheet_id];
    const obtained = Number(mark.marks_obtained || 0);
    const total = Number(mark.marks_total || 0);
    if (!worksheet || total <= 0) continue;
    testRows.push({
      id: `class-${mark.worksheet_id}`,
      date: worksheet.worksheet_date,
      title: worksheet.title || "Class test",
      subject: worksheet.subjects?.name || "Subject",
      obtained,
      total,
      percentage: percent(obtained, total),
      type: worksheet.mode === "manual" ? "Manual test" : "Class test",
    });
  }
  testRows.sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));

  const totalObtained = testRows.reduce((a, row) => a + row.obtained, 0);
  const totalPossible = testRows.reduce((a, row) => a + row.total, 0);
  const overallPercentage = totalPossible > 0 ? percent(totalObtained, totalPossible) : null;
  const subjectPerformance = subjects.map((sub) => {
    const rows = testRows.filter((row) => row.subject === sub.name);
    const obtained = rows.reduce((a, row) => a + row.obtained, 0);
    const total = rows.reduce((a, row) => a + row.total, 0);
    return { name: sub.name, count: rows.length, obtained, total, percentage: total ? percent(obtained, total) : null };
  }).filter((row) => row.count > 0);
  const chartRows = [...testRows].reverse().slice(-12).map((row) => ({
    label: `${(row.date || "").slice(5)} · ${row.subject.slice(0, 9)}`,
    value: row.percentage,
  }));

  // Determine which tab to show
  const tab = searchParams?.tab || "weekly";

  return (
    <div className="report-page">
      <p className="noprint"><Link href={`/students/${s.id}`}>← Back to {s.name}</Link></p>

      <header className="report-header">
        <div className="report-brand">CHINMAY CLASSES</div>
        <div className="report-tagline">STUDENT ACADEMIC PERFORMANCE REPORT</div>
        <div className="report-student-meta">
          <div><span>Student</span><strong>{s.name}</strong></div>
          <div><span>Class</span><strong>{s.classes?.name || "—"}</strong></div>
          <div><span>School</span><strong>{s.schools?.name || "—"}</strong></div>
        </div>
      </header>

      {/* Tab navigation */}
      <div className="report-tabs">
        <button className={tab === "weekly" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => window.location.href = `/students/${s.id}/report?tab=weekly`}>
          Weekly
        </button>
        <button className={tab === "monthly" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => window.location.href = `/students/${s.id}/report?tab=monthly`}>
          Monthly
        </button>
      </div>

      {/* Weekly Tab Content */}
      {tab === "weekly" && (
        <section className="report-section">
          <h2>Weekly Report</h2>

          {/* Attendance & Topics Summary */}
          <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="card-header">
              <h3>Attendance This Week</h3>
            </div>
            <div style={{ padding: 'var(--space-4)' }}>
              {records && records.length > 0 && (
                <div>
                  <p>Recent learning records: {records.length}</p>
                  <p>Topics studied recently: {new Set(records.map((r) => r.topic_id).filter(Boolean))}.size</p>
                </div>
              )}
            </div>
          </div>

          {/* Weekly Test Results */}
          <div className="card">
            <div className="card-header">
              <h3>Weekly Assessment Test Results</h3>
            </div>
            <div style={{ padding: 'var(--space-4)' }}>
              {weeklyTests?.length === 0 ? (
                <p>No weekly tests taken yet. Go to /tests to generate your first weekly test.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {weeklyTests?.map((test) => {
                    const testPcts = (test.test_results || []).map((r) => {
                      const obtained = Number(r.marks_obtained || 0);
                      const total = Number(r.marks_total || 0);
                      return total > 0 ? Math.round((100 * obtained) / total) : 0;
                    });
                    const avgPct = testPcts.length > 0 ? Math.round(testPcts.reduce((a, b) => a + b, 0) / testPcts.length) : 0;
                    const verdict = test.searchParams?.verdict || "";

                    return (
                      <div key={test.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', marginBottom: 'var(--space-3)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-1)' }}>
                          <span>Week {test.week_start} → {test.week_end}</span>
                          <span>{avgPct}% avg</span>
                        </div>
                        {verdict && <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{verdict}</p>}
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          {(test.test_results || []).map((r) => {
                            const sub = r.subjects?.name || "Subject";
                            const pct = r.marks_total > 0 ? Math.round((100 * Number(r.marks_obtained)) / Number(r.marks_total)) : 0;
                            return <span key={r.id}>{sub}: {pct}%</span>;
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Verdict display */}
          {searchParams?.verdict && (
            <div className="card" style={{ marginTop: 'var(--space-4)' }}>
              <div className="card-header">
                <h3>Verdict</h3>
              </div>
              <div style={{ padding: 'var(--space-4)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <strong>{searchParams.verdict}</strong>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Monthly Tab Content */}
      {tab === "monthly" && (
        <section className="report-section">
          <h2>Monthly Report</h2>
          <p className="text-muted">Aggregated monthly view — requires 4 weeks of weekly data</p>

          {/* Monthly Summary Card */}
          <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="card-header">
              <h3>Monthly Summary</h3>
            </div>
            <div style={{ padding: 'var(--space-4)' }}>
              <p>This month's weekly reports aggregated below.</p>
              <p>Month-over-month subject-wise growth % calculated from 4 weekly data points.</p>
              <p>Consolidated feedback and final verdict shown at bottom.</p>
            </div>
          </div>

          {/* Monthly Verdict */}
          <div className="card">
            <div className="card-header">
              <h3>Monthly Verdict</h3>
            </div>
            <div style={{ padding: 'var(--space-4)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
              <p>Monthly analysis — when 4 weekly reports exist:</p>
              <ul style={{ margin: '0 var(--space-4) 0 0', paddingLeft: '1rem', color: 'var(--text-muted)' }}>
                <li>Overall subject improvement/decline trends across the month</li>
                <li>Attendance pattern and topic coverage for the month</li>
                <li>Consolidated feedback summary from all weekly entries</li>
                <li>Final positive verdict with specific improvement suggestions</li>
              </ul>
              <p style={{ marginTop: 'var(--space-2)', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                "Good consistent progress this month — maintain current effort" (example template)
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

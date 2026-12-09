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
          <div><span>Report date</span><strong>{formatDate(today)}</strong></div>
        </div>
      </header>

      <section className="report-summary-grid">
        <div className="report-summary-card"><span>Tests recorded</span><strong>{testRows.length}</strong></div>
        <div className="report-summary-card"><span>Overall test score</span><strong>{overallPercentage === null ? "—" : `${overallPercentage}%`}</strong></div>
        <div className="report-summary-card"><span>Topics mastered</span><strong>{sum("learned")}</strong></div>
        <div className="report-summary-card"><span>Topics to revise</span><strong>{sum("needs_practice") + sum("not_learned")}</strong></div>
      </section>

      <section className="card report-section">
        <h2>Test performance — every recorded test</h2>
        <p className="report-muted">Each row shows the test date, subject, marks obtained, maximum marks and percentage. Manual tests and weekly assessments are included.</p>
        {testRows.length ? (
          <>
            <div className="report-chart">
              <h3>Recent test scores (%)</h3>
              <BarChart data={chartRows} unit="%" max={100} />
            </div>
            <div className="report-table-wrap">
              <table className="table report-test-table">
                <thead><tr><th>Date</th><th>Test</th><th>Subject</th><th className="report-right">Marks</th><th className="report-right">Score</th><th>Performance</th></tr></thead>
                <tbody>
                  {testRows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDate(row.date)}</td>
                      <td><strong>{row.title}</strong><small>{row.type}</small></td>
                      <td>{row.subject}</td>
                      <td className="report-right">{row.obtained} / {row.total}</td>
                      <td className="report-right"><strong>{row.percentage}%</strong></td>
                      <td>
                        <div className="report-score-cell">
                          <div className="report-score-track"><span style={{ width: `${row.percentage}%` }} /></div>
                          <small>{performanceLabel(row.percentage)}</small>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : <p className="report-empty">No marked tests found for this student yet.</p>}
      </section>

      {subjectPerformance.length > 0 && (
        <section className="card report-section">
          <h2>Subject-wise test performance</h2>
          <div className="report-subject-grid">
            {subjectPerformance.map((row) => (
              <div className="report-subject-row" key={row.name}>
                <div className="report-subject-heading"><strong>{row.name}</strong><span>{row.obtained} / {row.total} · {row.percentage}%</span></div>
                <div className="report-score-track"><span style={{ width: `${row.percentage}%` }} /></div>
                <small>{row.count} test{row.count === 1 ? "" : "s"} · {performanceLabel(row.percentage)}</small>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card report-section">
        <h2>Subject-wise learning progress</h2>
        {subjectRows.length === 0 && <p className="report-muted">No subjects selected.</p>}
        {subjectRows.map((row) => (
          <div key={row.sub.id} className="report-progress-row">
            <strong>{row.sub.name}</strong>
            <span className="report-muted">{row.b.learned} of {row.b.total} topics mastered</span>
            {row.b.total ? <StackedBar b={row.b} /> : <p className="report-muted">No topics for this class yet.</p>}
          </div>
        ))}
      </section>

      <section className="card report-section">
        <h2>Learning activity — topics mastered per week</h2>
        <BarChart data={weeklyTopicCounts(records || [], "learned", 8, today)} color="#12805c" />
      </section>

      <section className="card report-section">
        <h2>Topics mastered</h2>
        {mastered.length ? mastered.map((item, index) => <div key={index}>✓ {item}</div>) : <p className="report-muted">None recorded yet.</p>}
        <h2 className="report-subheading">Topics requiring revision</h2>
        {revise.length ? revise.map((item, index) => <div key={index}>• {item}</div>) : <p className="report-muted">None recorded.</p>}
      </section>

      <section className="card report-section">
        <h2>Recommended next learning targets</h2>
        {subjectRows.map((row) => <div key={row.sub.id}><strong>{row.sub.name}:</strong> {row.next?.name || "—"}</div>)}
      </section>

      <footer className="report-footer">
        <span>CHINMAY CLASSES · Academic Progress Record</span>
        <span>Teacher's signature: ____________________</span>
      </footer>
      <div className="noprint"><PrintButton /></div>
    </div>
  );
}

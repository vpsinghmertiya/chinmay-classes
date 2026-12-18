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

export default async function Report({ params, searchParams }) {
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
      .select("id,week_start,week_end,subject_snapshot,feedback,verdict,test_results(id,subject_id,marks_obtained,marks_total,subjects(name))")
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

  // Weekly results use the saved subject snapshot, not today's subject assignments.
  // Only saved result rows are included; subjects with blank marks are not zeroes.
  const testRows = [];
  for (const test of weeklyTests || []) {
    const snapshot = Array.isArray(test.subject_snapshot) ? test.subject_snapshot : [];
    const snapshotNames = Object.fromEntries(snapshot.map((subject) => [subject.subject_id, subject.name]));
    for (const result of test.test_results || []) {
      if (result.marks_obtained == null || result.marks_obtained === "" || result.marks_total == null || result.marks_total === "") continue;
      const obtained = Number(result.marks_obtained);
      const total = Number(result.marks_total);
      if (!Number.isFinite(obtained) || !Number.isFinite(total) || obtained < 0 || total <= 0) continue;
      const subjectName = snapshotNames[result.subject_id] || result.subjects?.name || "Subject";
      testRows.push({
        id: `weekly-${test.id}-${result.subject_id}`,
        weeklyTestId: test.id,
        date: test.week_end,
        title: "Weekly Assessment",
        subject: subjectName,
        obtained,
        total,
        percentage: percent(obtained, total),
        feedback: test.feedback || "",
        verdict: test.verdict || "",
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
    if (mark.marks_obtained == null || mark.marks_obtained === "" || mark.marks_total == null || mark.marks_total === "") continue;
    const obtained = Number(mark.marks_obtained);
    const total = Number(mark.marks_total);
    if (!worksheet || !Number.isFinite(obtained) || !Number.isFinite(total) || obtained < 0 || total <= 0) continue;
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
  const subjectPerformance = [...new Set(testRows.map((row) => row.subject))].map((name) => {
    const rows = testRows.filter((row) => row.subject === name);
    const obtained = rows.reduce((a, row) => a + row.obtained, 0);
    const total = rows.reduce((a, row) => a + row.total, 0);
    return { name, count: rows.length, obtained, total, percentage: total ? percent(obtained, total) : null };
  }).filter((row) => row.count > 0);
  const weeklyOnlyRows = testRows.filter((row) => row.type === "Weekly test");
  const classTestRows = testRows.filter((row) => row.type !== "Weekly test");
  const weeklyObtained = weeklyOnlyRows.reduce((a, row) => a + row.obtained, 0);
  const weeklyPossible = weeklyOnlyRows.reduce((a, row) => a + row.total, 0);
  const weeklyCombinedPercentage = weeklyPossible > 0 ? percent(weeklyObtained, weeklyPossible) : null;
  const weeklySubjectPerformance = [...new Set(weeklyOnlyRows.map((row) => row.subject))].map((name) => {
    const rows = weeklyOnlyRows.filter((row) => row.subject === name);
    const obtained = rows.reduce((sum, row) => sum + row.obtained, 0);
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    return { name, count: rows.length, obtained, total, percentage: total > 0 ? percent(obtained, total) : null };
  });
  const chartRows = [...testRows].reverse().slice(-12).map((row) => ({
    label: `${(row.date || "").slice(5)} · ${row.subject.slice(0, 9)}`,
    value: row.percentage,
  }));


  // Academic Growth Analysis: Class Assessment and Weekly Assessment remain separate.
  const growthRows = testRows.map((row) => ({
    ...row,
    category: row.type === "Weekly test" ? "Weekly Assessment" : "Class Assessment",
    exactPercentage: (100 * row.obtained) / row.total,
  }));

  function calculateGrowthTrend(rows) {
    const sorted = [...rows].sort((a, b) =>
      (a.date || "").localeCompare(b.date || "") ||
      (a.title || "").localeCompare(b.title || "") ||
      (a.id || "").localeCompare(b.id || "")
    );

    if (sorted.length < 4) {
      return {
        status: "Building baseline",
        previousAverage: null,
        latestAverage: null,
        change: null,
        count: sorted.length,
      };
    }

    const previous = sorted.slice(-4, -2);
    const latest = sorted.slice(-2);

    const avg = (items) =>
      items.reduce((sum, row) => sum + row.exactPercentage, 0) / items.length;

    const previousAverage = avg(previous);
    const latestAverage = avg(latest);
    const change = latestAverage - previousAverage;

    let status = "Stable";
    if (change >= 5) status = "Improving";
    else if (change <= -5) status = "Declining";

    return {
      status,
      previousAverage,
      latestAverage,
      change,
      count: sorted.length,
    };
  }

  const growthGroupMap = new Map();

  for (const row of growthRows) {
    const key = row.category + "::" + row.subject;
    if (!growthGroupMap.has(key)) {
      growthGroupMap.set(key, {
        category: row.category,
        subject: row.subject,
        rows: [],
      });
    }
    growthGroupMap.get(key).rows.push(row);
  }

  const growthGroups = [...growthGroupMap.values()]
    .map((group) => ({
      ...group,
      ...calculateGrowthTrend(group.rows),
    }))
    .sort((a, b) =>
      a.category.localeCompare(b.category) ||
      a.subject.localeCompare(b.subject)
    );

  const evaluatedGrowth = growthGroups.filter(
    (group) => group.status !== "Building baseline"
  );
  const hasBaseline = growthGroups.some(
    (group) => group.status === "Building baseline"
  );

  let overallGrowthStatus = "Building baseline";

  if (evaluatedGrowth.length > 0) {
    const statuses = [...new Set(evaluatedGrowth.map((group) => group.status))];
    overallGrowthStatus =
      hasBaseline || statuses.length > 1 ? "Mixed" : statuses[0];
  }

  const growthHistory = [...growthRows].sort((a, b) =>
    (b.date || "").localeCompare(a.date || "") ||
    (b.title || "").localeCompare(a.title || "")
  );

  const futureGrowthCount = growthRows.filter(
    (row) => row.date && row.date > today
  ).length;

  const growthTopicRows = subjectRows.flatMap(({ sub, topics }) =>
    topics.map((topic) => ({
      subject: sub.name,
      topic: topic.name,
      status: progress[topic.id]?.status || "not_started",
      label: STATUS_LABEL[progress[topic.id]?.status] || "Not started",
    }))
  ).filter((row) => row.label !== "Not started");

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
        <Link className={tab === "weekly" ? "btn btn--primary" : "btn btn--secondary"}
          href={`/students/${s.id}/report?tab=weekly`}>Weekly</Link>
        <Link className={tab === "monthly" ? "btn btn--primary" : "btn btn--secondary"}
          href={`/students/${s.id}/report?tab=monthly`}>Monthly</Link>
        <Link className={tab === "growth" ? "btn btn--primary" : "btn btn--secondary"}
          href={`/students/${s.id}/report?tab=growth`}>Growth</Link>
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
                  <p>Topics studied recently: {new Set(records.map((r) => r.topic_id).filter(Boolean)).size}</p>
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
                    const results = test.test_results || [];
                    const obtainedTotal = results.reduce((sum, r) => sum + Number(r.marks_obtained), 0);
                    const possibleTotal = results.reduce((sum, r) => sum + Number(r.marks_total), 0);
                    const avgPct = possibleTotal > 0 ? percent(obtainedTotal, possibleTotal) : null;
                    const verdict = test.verdict || "";

                    return (
                      <div key={test.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', marginBottom: 'var(--space-3)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-1)' }}>
                          <span>Week {test.week_start} → {test.week_end}</span>
                          <span>{avgPct === null ? "No marks entered" : `${avgPct}% combined`}</span>
                        </div>
                        {verdict && <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{verdict}</p>}
                        {test.feedback && <p style={{ fontSize: '0.875rem', margin: 'var(--space-1) 0' }}>Teacher feedback: {test.feedback}</p>}
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          {(test.test_results || []).map((r) => {
                            const sub = (Array.isArray(test.subject_snapshot) ? test.subject_snapshot.find((item) => item.subject_id === r.subject_id)?.name : null) || r.subjects?.name || "Subject";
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

          {weeklyOnlyRows.length > 0 && (
            <div className="card" style={{ marginTop: "var(--space-4)" }}>
              <div className="card-header"><h3>Weekly test summary</h3></div>
              <div style={{ padding: "var(--space-4)" }}>
                <p><strong>Combined result:</strong> {weeklyObtained} / {weeklyPossible} ({weeklyCombinedPercentage}%) across entered marks.</p>
                <h4>Subject-wise performance</h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  {weeklySubjectPerformance.map((row) => (
                    <div key={row.name} style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", borderBottom: "1px solid var(--border)", padding: "var(--space-2) 0" }}>
                      <span>{row.name} · {row.count} result(s)</span>
                      <strong>{row.obtained}/{row.total} ({row.percentage}%)</strong>
                    </div>
                  ))}
                </div>
                <p className="text-muted" style={{ fontSize: "0.82rem", marginBottom: 0 }}>Subjects without entered marks are excluded, not counted as zero.</p>
              </div>
            </div>
          )}

          {/* Class Test Results */}
          <div className="card" style={{ marginTop: "var(--space-4)" }}>
            <div className="card-header">
              <h3>Class Test Results</h3>
            </div>
            <div style={{ padding: "var(--space-4)" }}>
              {classTestRows.length === 0 ? (
                <p>No class test marks recorded yet.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  {classTestRows.map((row) => (
                    <div key={row.id} style={{
                      padding: "var(--space-3)",
                      borderRadius: "var(--radius-md)",
                      background: "var(--surface-hover)",
                      border: "1px solid var(--border)"
                    }}>
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "var(--space-2)",
                        flexWrap: "wrap"
                      }}>
                        <strong>{row.title}</strong>
                        <strong>{row.percentage}%</strong>
                      </div>
                      <p style={{ margin: "var(--space-1) 0", color: "var(--text-muted)" }}>
                        {row.subject} - {row.type}
                      </p>
                      <p style={{ margin: 0 }}>
                        Marks: {row.obtained} / {row.total}
                      </p>
                      <p style={{ margin: "var(--space-1) 0 0", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                        Date: {formatDate(row.date)}
                      </p>
                    </div>
                  ))}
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

      {/* Academic Growth Tab Content */}
      {tab === "growth" && (
        <section className="report-section growth-report">
          <h2>Academic Growth Analysis</h2>
          <p className="text-muted">
            Performance trends are calculated separately for each subject and assessment category.
          </p>

          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <div className="card-header">
              <h3>Overall Growth Status</h3>
            </div>
            <div style={{ padding: "var(--space-4)" }}>
              <strong>{overallGrowthStatus}</strong>
              <p className="text-muted" style={{ marginBottom: 0 }}>
                Based on comparable assessment results. At least four results are needed for a trend.
              </p>
            </div>
          </div>

          {futureGrowthCount > 0 && (
            <div className="growth-date-warning" style={{ marginBottom: "var(--space-4)" }}>
              Review {futureGrowthCount} assessment record(s) dated in the future. They are included in this analysis.
            </div>
          )}

          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <div className="card-header">
              <h3>Subject-wise Growth Trends</h3>
            </div>
            <div className="growth-table-wrap">
              {growthGroups.length === 0 ? (
                <p className="growth-empty">No assessment marks recorded yet.</p>
              ) : (
                <table className="growth-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Subject</th>
                      <th>Previous 2 Avg.</th>
                      <th>Latest 2 Avg.</th>
                      <th>Change</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {growthGroups.map((group) => (
                      <tr key={group.category + group.subject}>
                        <td>{group.category}</td>
                        <td>{group.subject}</td>
                        <td>{group.previousAverage == null ? "?" : group.previousAverage.toFixed(1) + "%"}</td>
                        <td>{group.latestAverage == null ? "?" : group.latestAverage.toFixed(1) + "%"}</td>
                        <td>
                          {group.change == null
                            ? "?"
                            : (group.change > 0 ? "+" : "") + group.change.toFixed(1) + " pp"}
                        </td>
                        <td>
                          <span className="growth-status">{group.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <p className="growth-footnote">
              Each assessment percentage is compared equally. Improving: +5 percentage points or more;
              Declining: -5 percentage points or less; otherwise Stable.
            </p>
          </div>

          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <div className="card-header">
              <h3>Topic Learning Progress</h3>
            </div>
            <div className="growth-table-wrap">
              {growthTopicRows.length === 0 ? (
                <p className="growth-empty">No topic progress available for currently assigned subjects.</p>
              ) : (
                <table className="growth-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Topic</th>
                      <th>Learning Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {growthTopicRows.map((row, index) => (
                      <tr key={row.subject + row.topic + index}>
                        <td>{row.subject}</td>
                        <td>{row.topic}</td>
                        <td>{row.label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <p className="growth-footnote">
              Topic learning status is separate from assessment performance.
            </p>
          </div>

          <div className="card">
            <div className="card-header">
              <h3>Detailed Assessment History</h3>
            </div>
            <div className="growth-table-wrap">
              {growthHistory.length === 0 ? (
                <p className="growth-empty">No entered assessment marks to display.</p>
              ) : (
                <table className="growth-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Category</th>
                      <th>Assessment</th>
                      <th>Subject</th>
                      <th>Marks</th>
                      <th>Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {growthHistory.map((row) => (
                      <tr key={row.id}>
                        <td>{formatDate(row.date)}</td>
                        <td>{row.category}</td>
                        <td>{row.title}</td>
                        <td>{row.subject}</td>
                        <td>{row.obtained} / {row.total}</td>
                        <td>{row.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <p className="growth-footnote">
              Original assessment titles, dates and entered marks are retained. Blank marks are excluded, not counted as zero.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

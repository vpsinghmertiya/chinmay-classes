import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

function pct(obtained, total) {
  return total > 0 ? (100 * obtained) / total : null;
}

function average(rows) {
  return rows.length
    ? rows.reduce((sum, row) => sum + row.percentage, 0) / rows.length
    : null;
}

function trendFor(rows) {
  const sorted = [...rows].sort((a, b) =>
    (a.date || "").localeCompare(b.date || "") ||
    (a.title || "").localeCompare(b.title || "")
  );
  if (sorted.length < 4) return "Building baseline";

  const previous = average(sorted.slice(-4, -2));
  const recent = average(sorted.slice(-2));
  if (previous === null || recent === null) return "Building baseline";

  const difference = recent - previous;
  if (difference >= 5) return "Improving";
  if (difference <= -5) return "Declining";
  return "Stable";
}

function studentTrend(rows) {
  const groups = new Map();

  for (const row of rows) {
    const key = `${row.category}::${row.subject}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  const statuses = [...groups.values()].map(trendFor);

  if (!statuses.length || statuses.every((status) => status === "Building baseline")) {
    return "Building baseline";
  }
  if (statuses.includes("Building baseline")) return "Mixed";
  if (statuses.every((status) => status === "Improving")) return "Improving";
  if (statuses.every((status) => status === "Declining")) return "Declining";
  if (statuses.every((status) => status === "Stable")) return "Stable";
  return "Mixed";
}

function statusStyle(status) {
  if (status === "Improving") return { color: "#067647", background: "#ecfdf3" };
  if (status === "Declining") return { color: "#b42318", background: "#fef3f2" };
  if (status === "Stable") return { color: "#175cd3", background: "#eff8ff" };
  if (status === "Mixed") return { color: "#b54708", background: "#fffaeb" };
  return { color: "#475467", background: "#f2f4f7" };
}

export default async function AcademicGrowthPage() {
  const supabase = createClient();
  const today = todayIST();

  const { data: students, error: studentError } = await supabase
    .from("students")
    .select("id,name,class_id,classes(name)")
    .eq("active", true)
    .order("name");

  if (studentError) {
    return <div className="card"><h2>Academic Growth</h2><p>Unable to load students. Please refresh or check the database connection.</p></div>;
  }

  const studentIds = (students || []).map((student) => student.id);
  if (!studentIds.length) {
    return <div><h1 className="page-title">Academic Growth</h1><div className="card"><p>No active students found.</p></div></div>;
  }

  const [{ data: classMarks }, { data: weeklyTests }, { data: progress }] = await Promise.all([
    supabase.from("class_test_marks")
      .select("student_id,worksheet_id,marks_obtained,marks_total")
      .in("student_id", studentIds),
    supabase.from("weekly_tests")
      .select("id,student_id,week_end,test_results(subject_id,marks_obtained,marks_total,subjects(name))")
      .in("student_id", studentIds)
      .order("week_end", { ascending: true }),
    supabase.from("student_topic_progress")
      .select("student_id,topic_id,status")
      .in("student_id", studentIds),
  ]);

  const worksheetIds = [...new Set((classMarks || []).map((mark) => mark.worksheet_id).filter(Boolean))];
  let worksheetMap = {};

  if (worksheetIds.length) {
    const { data: worksheets } = await supabase.from("worksheets")
      .select("id,title,worksheet_date,subject_id,subjects(name)")
      .in("id", worksheetIds);

    worksheetMap = Object.fromEntries((worksheets || []).map((worksheet) => [worksheet.id, worksheet]));
  }

  const rowsByStudent = new Map(studentIds.map((id) => [id, []]));

  for (const mark of classMarks || []) {
    const worksheet = worksheetMap[mark.worksheet_id];
    if (mark.marks_obtained === null || mark.marks_obtained === undefined ||
        mark.marks_total === null || mark.marks_total === undefined) continue;
    const obtained = Number(mark.marks_obtained);
    const total = Number(mark.marks_total);

    if (!worksheet || !Number.isFinite(obtained) || !Number.isFinite(total) || total <= 0) continue;

    rowsByStudent.get(mark.student_id)?.push({
      date: worksheet.worksheet_date,
      title: worksheet.title || "Class assessment",
      subject: worksheet.subjects?.name || "Subject",
      obtained,
      total,
      percentage: pct(obtained, total),
      category: "Class Assessment",
      futureDate: Boolean(worksheet.worksheet_date && worksheet.worksheet_date > today),
    });
  }

  for (const test of weeklyTests || []) {
    for (const result of test.test_results || []) {
      if (result.marks_obtained === null || result.marks_obtained === undefined ||
          result.marks_total === null || result.marks_total === undefined) continue;
      const obtained = Number(result.marks_obtained);
      const total = Number(result.marks_total);

      if (!Number.isFinite(obtained) || !Number.isFinite(total) || total <= 0) continue;

      rowsByStudent.get(test.student_id)?.push({
        date: test.week_end,
        title: "Weekly Assessment",
        subject: result.subjects?.name || "Subject",
        obtained,
        total,
        percentage: pct(obtained, total),
        category: "Weekly Assessment",
        futureDate: Boolean(test.week_end && test.week_end > today),
      });
    }
  }

  const progressByStudent = new Map(studentIds.map((id) => [id, {
    learned: 0,
    in_progress: 0,
    needs_practice: 0,
    not_learned: 0,
    total: 0,
  }]));

  for (const item of progress || []) {
    const summary = progressByStudent.get(item.student_id);
    if (!summary) continue;
    summary.total += 1;
    if (Object.prototype.hasOwnProperty.call(summary, item.status)) summary[item.status] += 1;
  }

  const studentRows = (students || []).map((student) => {
    const assessments = rowsByStudent.get(student.id) || [];
    const trend = studentTrend(assessments);
    const topic = progressByStudent.get(student.id);
    const averageScore = average(assessments);

    return {
      ...student,
      assessments,
      trend,
      topic,
      averageScore,
      decliningSubjects: [...new Set(
        assessments
          .filter((row) => row.category === "Class Assessment" || row.category === "Weekly Assessment")
          .map((row) => `${row.category}::${row.subject}`)
      )].filter((key) => trendFor(assessments.filter((row) => `${row.category}::${row.subject}` === key)) === "Declining").length,
    };
  });

  const counts = {
    improving: studentRows.filter((student) => student.trend === "Improving").length,
    stable: studentRows.filter((student) => student.trend === "Stable").length,
    declining: studentRows.filter((student) => student.trend === "Declining").length,
    baseline: studentRows.filter((student) => ["Building baseline", "Mixed"].includes(student.trend)).length,
  };

  const totalClassResults = studentRows.reduce((sum, student) =>
    sum + student.assessments.filter((row) => row.category === "Class Assessment").length, 0);
  const totalWeeklyResults = studentRows.reduce((sum, student) =>
    sum + student.assessments.filter((row) => row.category === "Weekly Assessment").length, 0);
  const futureAssessments = studentRows.flatMap((student) =>
    student.assessments
      .filter((row) => row.futureDate)
      .map((row) => ({
        ...row,
        studentId: student.id,
        studentName: student.name,
      }))
  ).sort((a, b) => (a.date || "").localeCompare(b.date || ""));

  const futureDateCount = futureAssessments.length;

  return (
    <div className="growth-page">
      <div className="growth-heading">
        <div>
          <h1 className="page-title">Academic Growth</h1>
          <p className="page-subtitle">Student performance trends, subject progress and teacher attention points.</p>
        </div>
        <Link href="/students" className="btn btn--secondary">Students</Link>
      </div>

      <div className="growth-summary-grid">
        <div className="growth-summary-card"><span>Improving</span><strong>{counts.improving}</strong></div>
        <div className="growth-summary-card"><span>Stable</span><strong>{counts.stable}</strong></div>
        <div className="growth-summary-card"><span>Declining</span><strong>{counts.declining}</strong></div>
        <div className="growth-summary-card"><span>Building baseline / Mixed</span><strong>{counts.baseline}</strong></div>
      </div>

      <div className="card growth-info">
        <h2>How growth is calculated</h2>
        <p>Results are compared separately for each student, subject and assessment category. The latest two results are compared with the previous two results using percentages, not raw marks.</p>
        <p>At least four comparable results are required. A difference of 5 percentage points or more indicates improvement or decline. Missing marks are excluded, never treated as zero.</p>
        <div className="growth-category-counts">
          <span>Class Assessment results: <strong>{totalClassResults}</strong></span>
          <span>Weekly Assessment results: <strong>{totalWeeklyResults}</strong></span>
        </div>
        {futureDateCount > 0 && (
          <p className="growth-date-warning">
            Date review: {futureDateCount} result(s) have saved dates later than today. They are included using their saved dates; please verify those dates.
          </p>
        )}
      </div>

      {futureAssessments.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Future-dated Assessments — Please Review</h2>
          </div>
          <div className="growth-table-wrap">
            <table className="growth-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Category</th>
                  <th>Assessment</th>
                  <th>Subject</th>
                  <th>Saved date</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {futureAssessments.map((row, index) => (
                  <tr key={`${row.studentId}-${row.category}-${row.title}-${row.date}-${index}`}>
                    <td><strong>{row.studentName}</strong></td>
                    <td>{row.category}</td>
                    <td>{row.title}</td>
                    <td>{row.subject}</td>
                    <td>{row.date || "—"}</td>
                    <td>
                      <Link href={`/students/${row.studentId}/report?tab=growth`}>
                        View report
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="growth-footnote">
            These records are included using their saved dates. Check the dates and correct them in the original assessment if necessary.
          </p>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="card-title">Student-wise growth overview</h2></div>
        <div className="growth-table-wrap">
          <table className="growth-table">
            <thead><tr>
              <th>Student</th><th>Class</th><th>Results</th><th>Average</th><th>Growth status</th><th>Topic progress</th><th></th>
            </tr></thead>
            <tbody>
              {studentRows.map((student) => {
                const style = statusStyle(student.trend);
                return (
                  <tr key={student.id}>
                    <td><strong>{student.name}</strong></td>
                    <td>{student.classes?.name || "—"}</td>
                    <td>{student.assessments.length}</td>
                    <td>{student.averageScore === null ? "—" : `${Math.round(student.averageScore)}%`}</td>
                    <td><span className="growth-status" style={style}>{student.trend}</span></td>
                    <td>
                      {student.topic.total
                        ? `${student.topic.learned}/${student.topic.total} mastered`
                        : "No topic data"}
                    </td>
                    <td><Link href={`/students/${student.id}/report?tab=growth`}>View report</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card growth-attention">
        <div className="card-header"><h2 className="card-title">Teacher attention</h2></div>
        {counts.declining === 0 ? (
          <p>No students currently meet the declining trend rule. Continue recording assessments to build reliable trends.</p>
        ) : (
          <ul>
            {studentRows.filter((student) => student.trend === "Declining").map((student) => (
              <li key={student.id}>
                <strong>{student.name}</strong> — review recent subject-wise results and plan focused revision.
                <Link href={`/students/${student.id}/report?tab=growth`}> Open growth report</Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="growth-footnote">Topic progress is based on recorded topic statuses. It is shown separately from test performance. This dashboard is read-only and does not change student records.</p>
    </div>
  );
}

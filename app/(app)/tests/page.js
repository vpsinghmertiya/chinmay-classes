import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { generateWeeklyTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";

function weekBounds(dateStr) {
  const start = new Date(dateStr + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const week_start = start.toISOString().slice(0, 10);
  start.setUTCDate(start.getUTCDate() + 6);
  return { week_start, week_end: start.toISOString().slice(0, 10) };
}

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const STATUS_CONFIG = {
  marked: { label: "Marked", className: "badge--success" },
  generated: { label: "Needs marking", className: "badge--warning" },
};

export default async function Tests({ searchParams }) {
  const supabase = createClient();
  const date = isDate(searchParams?.date) ? searchParams.date : todayIST();
  const studentId = String(searchParams?.student || "");
  const bounds = weekBounds(date);

  const [{ data: students }, { data: tests }] = await Promise.all([
    supabase.from("students").select("id,name,class_id,classes(name)")
      .eq("active", true).order("name"),
    supabase.from("weekly_tests")
      .select("id,student_id,week_start,week_end,status,subject_snapshot,students(name,classes(name))")
      .order("week_end", { ascending: false }).limit(40),
  ]);

  let subjectOptions = [];
  let existingTest = null;
  let existingTestHasResults = false;
  let selectedStudent = null;
  let loadError = "";

  if (studentId) {
    const [{ data: student }, { data: assigned, error: assignedError }, { data: learning, error: learningError }, { data: existing, error: existingError }] = await Promise.all([
      supabase.from("students").select("id,name,class_id").eq("id", studentId).maybeSingle(),
      supabase.from("student_subjects").select("subject_id").eq("student_id", studentId),
      supabase.from("daily_learning_records").select("subject_id,topic_id")
        .eq("student_id", studentId).gte("record_date", bounds.week_start).lte("record_date", bounds.week_end),
      supabase.from("weekly_tests").select("id,subject_snapshot,status")
        .eq("student_id", studentId).eq("week_end", bounds.week_end).maybeSingle(),
    ]);

    selectedStudent = student || null;
    existingTest = existing || null;

    if (existingTest && (!Array.isArray(existingTest.subject_snapshot) || existingTest.subject_snapshot.length === 0)) {
      const { data: legacyRows, error: legacyResultsError } = await supabase.from("test_results")
        .select("id").eq("weekly_test_id", existingTest.id).limit(1);

      if (legacyResultsError) {
        loadError = "Could not verify older test marks. Please refresh and retry.";
      } else {
        existingTestHasResults = (legacyRows || []).length > 0;
      }
    }
    if (assignedError || learningError || existingError) loadError = "Could not load the student's subject information. Please refresh.";
    if (student) {
      const assignedIds = new Set((assigned || []).map((r) => r.subject_id).filter(Boolean));
      const suggestedIds = new Set((learning || []).map((r) => r.subject_id).filter(Boolean));
      const allIds = [...new Set([...assignedIds, ...suggestedIds])];
      if (allIds.length) {
        const { data: subjects, error } = await supabase.from("subjects").select("id,name")
          .in("id", allIds).order("name");
        if (error) loadError = "Could not load subject names. Please refresh.";
        subjectOptions = (subjects || []).map((subject) => ({
          ...subject,
          suggested: suggestedIds.has(subject.id),
          topicCount: new Set((learning || []).filter((r) => r.subject_id === subject.id && r.topic_id).map((r) => r.topic_id)).size,
        }));
      }
    }
  }

  return (
    <>
      <div style={{ marginBottom: "var(--space-6)" }}>
        <h1 className="page-title">Weekly tests</h1>
        <p className="page-subtitle">Create one weekly assessment per student, choose subjects, and record marks.</p>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: "var(--space-5)" }}>{searchParams.error}</div>}

      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div className="card-header"><h2 className="card-title">1. Choose student and week</h2></div>
        <form method="get" action="/tests">
          <div className="form-row" style={{ gap: "var(--space-4)" }}>
            <div className="form-group" style={{ flex: 1, minWidth: 220 }}>
              <label htmlFor="student" className="form-label">Student</label>
              <select id="student" name="student" required defaultValue={studentId} className="form-select">
                <option value="">Select student</option>
                {(students || []).map((student) => (
                  <option key={student.id} value={student.id}>{student.name} · {student.classes?.name || "Class"}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ minWidth: 180 }}>
              <label htmlFor="date" className="form-label">Any date in the test week</label>
              <input id="date" name="date" type="date" defaultValue={date} required className="form-input" />
            </div>
          </div>
          <button type="submit" className="btn btn--secondary">Load subject suggestions</button>
        </form>
        {studentId && (
          <p className="text-muted" style={{ marginTop: "var(--space-4)", marginBottom: 0 }}>
            Selected week: <strong>{bounds.week_start}</strong> to <strong>{bounds.week_end}</strong> (Monday–Sunday).
          </p>
        )}
      </div>

      {studentId && (
        <div className="card" style={{ marginBottom: "var(--space-6)" }}>
          <div className="card-header"><h2 className="card-title">2. Choose subjects</h2></div>
          {loadError && <div className="alert alert--danger">{loadError}</div>}
          {!selectedStudent && !loadError && <div className="alert alert--warning">Student not found or inactive.</div>}
          {existingTest && Array.isArray(existingTest.subject_snapshot) && existingTest.subject_snapshot.length > 0 && (
            <div className="alert alert--success">
              A weekly test already exists for this student and week.{" "}
              <Link href={`/tests/${existingTest.id}/mark`}>Open and edit that test</Link>.
            </div>
          )}
          {existingTest && (!Array.isArray(existingTest.subject_snapshot) || existingTest.subject_snapshot.length === 0) && existingTestHasResults && (
            <div className="alert alert--warning">
              This older test contains saved marks but has no subject snapshot. Its records are protected and need manual review. No changes have been made.
            </div>
          )}
          {existingTest && (!Array.isArray(existingTest.subject_snapshot) || existingTest.subject_snapshot.length === 0) && !existingTestHasResults && !loadError && (
            <div className="alert alert--warning">
              This older test has no saved subjects or marks. Select subjects below to initialize the existing test while preserving its ID and week.
            </div>
          )}
          {(!existingTest || ((!Array.isArray(existingTest.subject_snapshot) || existingTest.subject_snapshot.length === 0) && !existingTestHasResults)) && selectedStudent && !loadError && (
            <>
              <p className="text-muted" style={{ marginBottom: "var(--space-4)" }}>
                Subjects studied during this Monday–Sunday week are suggested and preselected. You make the final selection. Assigned subjects can also be added.
              </p>
              {subjectOptions.length === 0 ? (
                <div className="alert alert--warning">
                  No assigned subjects or learning records were found. Add subjects to this student or record Daily Learning first.
                </div>
              ) : (
                <form action={generateWeeklyTest}>
                  <input type="hidden" name="student_id" value={studentId} />
                  <input type="hidden" name="date" value={date} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "var(--space-3)", marginBottom: "var(--space-5)" }}>
                    {subjectOptions.map((subject) => (
                      <label key={subject.id} style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)", padding: "var(--space-3)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--surface-hover)" }}>
                        <input type="checkbox" name="subject_ids" value={subject.id} defaultChecked={subject.suggested} style={{ marginTop: 4 }} />
                        <span>
                          <strong>{subject.name}</strong>
                          <span className="text-muted" style={{ display: "block", fontSize: "0.82rem" }}>
                            {subject.suggested ? `Suggested · ${subject.topicCount} topic(s) studied` : "Assigned subject"}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <SubmitButton pendingText="Creating weekly test…" className="btn btn--primary btn--lg">
                    {existingTest ? "Initialize existing weekly test" : "Create weekly test"}
                  </SubmitButton>
                </form>
              )}
            </>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="card-title">Recent tests</h2></div>
        {(tests || []).length === 0 ? (
          <div className="empty-state" style={{ padding: "var(--space-8)" }}>
            <h3 className="empty-state__title">No tests yet</h3>
            <p className="empty-state__message">Choose a student and create the first weekly test above.</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {(tests || []).map((test) => {
              const config = STATUS_CONFIG[test.status] || { label: test.status, className: "badge--neutral" };
              const count = Array.isArray(test.subject_snapshot) ? test.subject_snapshot.length : 0;
              return (
                <Link key={test.id} href={`/tests/${test.id}/mark`} style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-3)",
                  padding: "var(--space-4)", borderRadius: "var(--radius-md)", background: "var(--surface-hover)",
                  border: "1px solid var(--border)", color: "var(--text)", textDecoration: "none",
                }}>
                  <span style={{ minWidth: 0 }}>
                    <strong style={{ display: "block" }}>{test.students?.name || "Student"} · {test.students?.classes?.name || ""}</strong>
                    <span className="text-muted" style={{ fontSize: "0.875rem" }}>
                      {test.week_start} → {test.week_end} · {count} subject(s)
                    </span>
                  </span>
                  <span className={`badge ${config.className}`}>{config.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

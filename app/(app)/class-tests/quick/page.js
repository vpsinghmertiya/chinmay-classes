import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { quickMarksEntry } from "../actions";
import { todayIST } from "@/lib/dates";
import SubmitButton from "@/components/SubmitButton";

export default async function QuickMarksEntry({ searchParams }) {
  const supabase = createClient();
  const classId = searchParams?.classId ? Number(searchParams.classId) : "";
  const subjectId = searchParams?.subjectId || "";
  const totalMarks = searchParams?.totalMarks ? Number(searchParams.totalMarks) : "10";
  const date = searchParams?.date || todayIST();

  // If we have class and subject, show the form
  if (classId && subjectId) {
    const [{ data: cls }, { data: sub }] = await Promise.all([
      supabase.from("classes").select("id,name").eq("id", classId).single(),
      supabase.from("subjects").select("id,name").eq("id", subjectId).single(),
    ]);
    if (!cls || !sub) notFound();

    // Get all active students in this class
    const { data: students } = await supabase.from("students")
      .select("id,name").eq("class_id", classId).eq("active", true).order("name");

    const { data: existing } = searchParams?.worksheetId
      ? await supabase.from("class_test_marks")
          .select("student_id,marks_obtained")
          .eq("worksheet_id", searchParams.worksheetId)
      : { data: [] };

    const existingMarks = Object.fromEntries((existing || []).map((m) => [m.student_id, m.marks_obtained]));

    return (
      <div className="quick-marks-page">
        <p className="noprint">
          <Link href={`/class-tests?class=${cls.id}&subject=${sub.id}`}>
            â† Back to class tests
          </Link>
        </p>

      <header className="report-header">
        <div className="report-brand">CHINMAY CLASSES</div>
        <div className="report-tagline">QUICK MARKS ENTRY</div>
        <div className="report-student-meta">
          <div><span>Class</span><strong>{cls.name}</strong></div>
          <div><span>Subject</span><strong>{sub.name}</strong></div>
          <div><span>Date</span><strong>{date}</strong></div>
          <div><span>Total Marks</span><strong>{totalMarks}</strong></div>
        </div>
      </header>

      <main className="report-page">
        <div className="report-section">
          {searchParams?.saved === "1" && (
  <div role="status" style={{
    padding: "12px 16px",
    marginBottom: "16px",
    border: "1px solid #16a34a",
    borderRadius: "8px",
    background: "#f0fdf4",
    color: "#166534",
    fontWeight: 600
  }}>
    ✓ Marks saved successfully!
  </div>
)}
<h2>Enter Marks Per Student</h2>
          <p className="text-muted">
            Enter obtained marks for each student (out of {totalMarks}). Leave blank if absent.
          </p>

          {(students || []).length === 0 ? (
            <div className="empty-state">
              <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <path d="M22 3h-6a4 4 0 0 0-4 4v14a4 4 0 0 0 4-4H22"/>
              </svg>
              <h3 className="empty-state__title">No active students</h3>
              <p className="empty-state__message">Add students to this class first.</p>
            </div>
          ) : (
            <form action={quickMarksEntry.bind(null, searchParams?.worksheetId || "")}>
              <input type="hidden" name="class_id" value={cls.id} />
              <input type="hidden" name="subject_id" value={sub.id} />
              <input type="hidden" name="total_marks" defaultValue={totalMarks} />
              <input type="hidden" name="date" defaultValue={date} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {(students || []).map((s) => (
                  <div key={s.id} style={{ padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                    <span style={{ flex: 1, fontWeight: 500 }}>{s.name}</span>
                    <input
                      type="number"
                      name={`m_${s.id}`}
                      placeholder="â€”"
                      min="0"
                      max={totalMarks}
                      step="any"
                      defaultValue={existingMarks[s.id]?.toString() || ""}
                      className="form-input"
                      style={{ width: 80, justifyContent: 'center', textAlign: 'center' }}
                    />
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 'var(--space-4)', display: 'flex', justifyContent: 'flex-end' }}>
                <SubmitButton pendingText="Saving marksâ€¦" className="btn btn--primary btn--lg">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                    <path d="M22 11.08V12a10 10 0 0 1-5.93-9.14"/>
                    <polyline points="22 4 12 14.01 9 11.01"/>
                  </svg>
                  Save all marks
                </SubmitButton>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
    );
  }

  // Otherwise show the class + subject picker
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    supabase.from("classes").select("id,name").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
  ]);

  return (
    <div className="quick-marks-page">
      <header className="report-header">
        <div className="report-brand">CHINMAY CLASSES</div>
        <div className="report-tagline">QUICK MARKS ENTRY</div>
      </header>

      <main className="report-page">
        <div className="report-section">
          <h2>Quick Marks Entry</h2>

          <form method="get" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="form-row" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
              <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
                <label htmlFor="class" className="form-label">Class</label>
                <select id="class" name="classId" defaultValue={classId || ""} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                  <option value="">Select class</option>
                  {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
                <label htmlFor="subject" className="form-label">Subject</label>
                <select id="subject" name="subjectId" defaultValue={subjectId || ""} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                  <option value="">Select subject</option>
                  {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>

            <div className="form-row" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
              <div className="form-group" style={{ minWidth: 180, marginBottom: 0 }}>
                <label htmlFor="total" className="form-label">Total Marks</label>
                <input type="number" id="total" name="totalMarks" min="1" step="1" defaultValue={totalMarks} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
              <div className="form-group" style={{ minWidth: 180, marginBottom: 0 }}>
                <label htmlFor="date" className="form-label">Date</label>
                <input type="date" id="date" name="date" defaultValue={date} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
            </div>

            <button type="submit" className="btn btn--secondary">
              Show students
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}


import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuestionView from "@/components/QuestionView";
import PdfSheet from "@/components/PdfSheet";
import PrintButton from "@/components/PrintButton";
import SubmitButton from "@/components/SubmitButton";
import { paginate } from "@/lib/pdfLayout";
import { saveGroupMarks, deleteGroupTest } from "../actions";

export default async function GroupTestPage({ params, searchParams }) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, subjects(name), topics(name)")
    .eq("id", params.id).is("student_id", null).maybeSingle();
  if (!w) notFound();
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", w.id).order("position");
  const questions = (qs || []).map((q) => q.content);

  const classId = searchParams?.class ? Number(searchParams.class) : (w.topic_id ? (await supabase.from("topics").select("class_id").eq("id", w.topic_id).maybeSingle()).data?.class_id : null);
  const { data: students } = classId != null
    ? await supabase.from("students").select("id,name").eq("class_id", classId).eq("active", true).order("name")
    : { data: [] };

  const { data: marks } = await supabase.from("class_test_marks").select("*").eq("worksheet_id", w.id);
  const markByStudent = Object.fromEntries((marks || []).map((m) => [m.student_id, m]));

  const meta = {
    title: w.title, studentName: "Name: ____________", className: "", subjectName: w.subjects?.name || "",
    date: w.worksheet_date, topicName: "Class test", note: w.teaching_note,
  };
  const pages = paginate(questions, !!w.teaching_note);

  return (
    <>
      <p className="noprint" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <a href="/class-tests" style={{ color: 'var(--teal)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          Class tests
        </a>
        <span style={{ color: 'var(--text-muted)' }}>&bull;</span>
        <span>{w.title}</span>
      </p>

      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Marks saved successfully.</div>}
      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}

      <div className="card">
        <h2>{w.title}</h2>
        <p className="text-muted">{questions.length} questions · {w.worksheet_date}</p>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Marks</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: 'var(--space-4)' }}>
          Enter total obtained per student, out of <strong>{w.total_marks || questions.length}</strong>
        </p>

        {(students || []).length === 0 ? (
          <div className="empty-state">
            <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 16v-4l2 2"/>
            </svg>
            <h3 className="empty-state__title">No active students</h3>
            <p className="empty-state__message">No active students found in the class for this test.</p>
          </div>
        ) : (
          <form action={saveGroupMarks.bind(null, w.id)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {(students || []).map((s) => (
                <div key={s.id} style={{ padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                  <span style={{ flex: 1, fontWeight: 500 }}>{s.name}</span>
                  <input
                    type="number"
                    name={`m_${s.id}`}
                    placeholder="—"
                    min="0"
                    max={w.total_marks || questions.length}
                    step="any"
                    defaultValue={markByStudent[s.id]?.marks_obtained ?? ""}
                    className="form-input"
                    style={{ width: 100, justifyContent: 'center', textAlign: 'center' }}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 'var(--space-5)', display: 'flex', justifyContent: 'flex-end' }}>
              <SubmitButton pendingText="Saving marks…" className="btn btn--primary btn--lg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                  <path d="M22 11.08V12a10 10 0 0 1-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
                Save marks
              </SubmitButton>
            </div>
          </form>
        )}
      </div>

      <div className="card" style={{ marginTop: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Questions with answers</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {(qs || []).map((q, i) => (
            <div key={q.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
              <QuestionView key={q.id} q={q.content} n={i + 1} showAnswer />
            </div>
          ))}
        </div>
      </div>

      {questions.length > 0 && (
        <div style={{ marginTop: 'var(--space-6)' }}>
          <PrintButton />
          <div aria-hidden style={{ position: "absolute", left: -10000, top: 0 }}>
            <PdfSheet pages={pages} meta={meta} answers={false} />
          </div>
        </div>
      )}

      <form action={deleteGroupTest.bind(null, w.id)} style={{ marginTop: 'var(--space-6)' }}>
        <button type="submit" className="btn btn--danger btn--full" onClick={(e) => !confirm('Delete this test permanently? This cannot be undone.') && e.preventDefault()}>
          Delete this class test
        </button>
      </form>
    </>
  );
}
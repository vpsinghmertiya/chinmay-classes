import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuestionView from "@/components/QuestionView";
import { removeQuestion, discardWorksheet } from "../actions";
import WorksheetPdfTools from "@/components/WorksheetPdfTools";

export default async function WorksheetPage({ params, searchParams }) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, students(name, classes(name)), subjects(name), topics(name)").eq("id", params.id).maybeSingle();
  if (!w) notFound();
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", w.id).order("position");
  const draft = w.status === "draft";

  return (
    <>
      <p className="noprint" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <a href={`/students/${w.student_id}`} style={{ color: 'var(--teal)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          ← {w.students?.name}
        </a>
      </p>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}

      <div className="card">
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-4)' }}>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, letterSpacing: '.04em' }}>{w.title}</h1>
          <p style={{ margin: 'var(--space-2) 0 0 0', color: 'var(--text-secondary)', fontSize: '0.9375rem' }}>
            {w.students?.name} · {w.students?.classes?.name} · {w.subjects?.name}<br />
            Date: {w.worksheet_date} · Topic: {w.topics?.name || "—"}
          </p>
        </div>
        <p className="text-muted">Instructions: Complete all questions carefully.</p>
        {w.teaching_note && (
          <div className="alert alert--info" style={{ marginTop: 'var(--space-4)' }}>
            <strong>Teacher's explanation:</strong> {w.teaching_note}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {(qs || []).map((q, i) => (
            <div key={q.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
              <QuestionView q={q.content} n={i + 1} showAnswer />
              {draft && (
                <form action={removeQuestion.bind(null, w.id, q.id)} style={{ marginTop: 'var(--space-3)', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn--danger btn--sm" onClick={(e) => !confirm('Remove this question?') && e.preventDefault()}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                      <line x1="10" y1="11" x2="10" y2="17"/>
                      <line x1="14" y1="11" x2="14" y2="17"/>
                    </svg>
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      </div>

      <WorksheetPdfTools
        w={{ id: w.id, student_id: w.student_id, status: w.status, pdf_path: w.pdf_path, answer_key_path: w.answer_key_path }}
        meta={{ title: w.title, studentName: w.students?.name || "", className: w.students?.classes?.name || "", subjectName: w.subjects?.name || "", date: w.worksheet_date, topicName: w.topics?.name || "", note: w.teaching_note }}
        questions={(qs || []).map((q) => q.content)} />

      {draft ? (
        <form action={discardWorksheet.bind(null, w.id)} style={{ marginTop: 'var(--space-6)' }}>
          <button type="submit" className="btn btn--danger btn--full" onClick={(e) => !confirm('Discard this worksheet? All questions will be lost.') && e.preventDefault()}>
            Discard this draft
          </button>
        </form>
      ) : (
        <div style={{ marginTop: 'var(--space-6)', textAlign: 'center' }}>
          <Link href={`/students/${w.student_id}`} className="btn btn--outline">
            ← Back to student
          </Link>
        </div>
      )}
    </>
  );
}
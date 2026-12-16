import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { markWeeklyTest, clearMarks, deleteWeeklyTest, saveWeeklyTestMarks } from "../../actions";
import QuestionView from "@/components/QuestionView";
import PdfSheet from "@/components/PdfSheet";
import PrintButton from "@/components/PrintButton";
import SubmitButton from "@/components/SubmitButton";
import { paginate } from "@/lib/pdfLayout";

export default async function MarkTest({ params, searchParams }) {
  const supabase = createClient();
  const { data: t } = await supabase.from("weekly_tests")
    .select("*, students(name, classes(name))").eq("id", params.id).maybeSingle();
  if (!t) notFound();
  const { data: w } = t.worksheet_id
    ? await supabase.from("worksheets").select("id").eq("id", t.worksheet_id).maybeSingle()
    : { data: null };
  const { data: qs } = w
    ? await supabase.from("worksheet_questions").select("*, question_bank(topic_id, topics(subject_id, name))")
      .eq("worksheet_id", w.id).order("position")
    : { data: null };
  const questions = (qs || []).map((q) => q.content);

  const groups = {};
  (qs || []).forEach((q) => {
    const g = q.question_bank?.topics;
    const key = g?.subject_id || "general";
    (groups[key] ||= { name: g?.name || "General", count: 0 });
    groups[key].count++;
  });
  const subjectGroups = Object.entries(groups).filter(([k]) => k !== "general");
  const { data: existing } = await supabase.from("test_results").select("*, subjects(name)").eq("weekly_test_id", t.id);
  const marked = existing || [];

  const meta = {
    title: "Weekly Assessment Test", studentName: t.students?.name || "", className: t.students?.classes?.name || "",
    subjectName: subjectGroups.map(([, g]) => g.name).join(", ") || "Mixed",
    date: t.week_end, topicName: "This week's topics",
  };
  const pages = paginate(questions, false);

  return (
    <>
      <p className="noprint" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <a href="/tests" style={{ color: 'var(--teal)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          Weekly tests
        </a>
        <span style={{ color: 'var(--text-muted)' }}>&bull;</span>
        <span>{t.students?.name} · week {t.week_start} → {t.week_end}</span>
      </p>

      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Marks saved successfully.</div>}

      <div className="card">
        <h2>Weekly Test Marks</h2>
        <p className="text-muted">
          Enter marks obtained and total per subject. System will calculate % and show verdict.
        </p>
        {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}
        {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Marks saved and verdict calculated.</div>}

        <form action={saveWeeklyTestMarks.bind(null, t.id)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {subjectGroups.map(([k, g]) => (
              <div key={k} className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">{g.name} — obtained / total</label>
                <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                  <input name={`obt_${k}`} type="number" min="0" step="any" placeholder="0" required className="form-input" style={{ flex: 1, justifyContent: 'center', textAlign: 'center' }} />
                  <span className="text-muted" style={{ margin: '0', flexShrink: 0 }}>/</span>
                  <input name={`total_${k}`} type="number" min="1" step="any" required className="form-input" style={{ width: 80, justifyContent: 'center', textAlign: 'center' }} />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="form-label">Your feedback</label>
            <textarea name="feedback" rows={3} className="form-input" style={{ width: '100%', padding: '8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}></textarea>
          </div>

          <div style={{ marginTop: 'var(--space-4)', display: 'flex', justifyContent: 'flex-end' }}>
            <SubmitButton pendingText="Saving marks…" className="btn btn--primary btn--lg">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                <path d="M22 11.08V12a10 10 0 0 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
              Save marks & Calculate Verdict
            </SubmitButton>
          </div>
        </form>
      </div>

      {marked.length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="card-header">
            <h2 className="card-title">Marks recorded</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {marked.map((r) => (
              <div key={r.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)' }}>
                <div>
                  <span style={{ fontWeight: 500 }}>{r.subjects?.name || "Test"}</span>
                  <span className="text-muted" style={{ marginLeft: 'var(--space-3)', fontSize: '0.875rem' }}>
                    {r.marks_obtained} / {r.marks_total} ({Math.round((100 * Number(r.marks_obtained)) / Number(r.marks_total))}%)
                  </span>
                </div>
                <form action={clearMarks.bind(null, t.id)}>
                  <button type="submit" className="btn btn--outline btn--sm">Clear marks (re-mark)</button>
                </form>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 'var(--space-5)', display: 'flex', justifyContent: 'flex-end' }}>
            <form action={deleteWeeklyTest.bind(null, t.id)}>
              <button type="submit" className="btn btn--danger btn--sm">
                Delete this test
              </button>
            </form>
          </div>
        </div>
      )}

      {marked.length === 0 && questions.length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="card-header">
            <h2 className="card-title">Verdict</h2>
          </div>
          {searchParams?.verdict && (
            <div style={{ padding: 'var(--space-4)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', marginBottom: 'var(--space-4)' }}>
              <strong>{searchParams.verdict}</strong>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Questions with answers</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
          {(qs || []).map((q, i) => (
            <div key={q.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
              <QuestionView q={q.content} n={i + 1} showAnswer />
            </div>
          ))}
        </div>
      </div>

      {questions.length > 0 && (
        <div style={{ marginTop: 'var(--space-6)', display: 'flex', gap: 'var(--space-3)' }}>
          <PrintButton />
          <div aria-hidden style={{ position: "absolute", left: -10000, top: 0 }}>
            <PdfSheet pages={pages} meta={meta} answers={false} />
          </div>
        </div>
      )}
    </>
  );
}
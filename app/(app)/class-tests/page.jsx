import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { generateGroupTest, createManualTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";

const TEST_TYPES = {
  ai: { label: "AI-generated test", description: "Tick topics → AI reuses your approved questions; if none, it writes fresh ones.", icon: "robot" },
  manual: { label: "Manual/blank test", description: "No AI — blank template. Fill questions by hand after printing. Useful for power cuts or offline tests.", icon: "edit-3" },
};

const ICONS = {
  "robot": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M14 12h2"/><path d="M8 12h2"/><path d="M12 8v4"/><path d="M16 12a2 2 0 0 0-2-2h-1a2 2 0 0 0-2 2v1"/></svg>,
  "edit-3": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 13 8 13 4 7 4 7 20 17 20"/><path d="M9 14l-2-2 4-4 6-6 2-2z"/></svg>,
  "history": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12a4 4 0 1 1 4-4 4 4 0 0 1-4 4z"/><path d="M12 8v4l2 2"/></svg>,
};

export default async function ClassTests({ searchParams }) {
  const supabase = createClient();
  const clsId = searchParams?.class ?? "";
  const subjectId = searchParams?.subject || "";

  const [{ data: classes }, { data: subjects }, { data: tests }] = await Promise.all([
    supabase.from("classes").select("id,name").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("worksheets").select("id,title,worksheet_date,kind,subjects(name)").is("student_id", null).order("created_at", { descending: true }).limit(20),
  ]);

  let topicRows = [];
  if (clsId !== "" && subjectId) {
    const { data: t } = await supabase.from("topics").select("id,name,sequence")
      .eq("class_id", Number(clsId)).eq("subject_id", subjectId).order("sequence");
    topicRows = t || [];
  }
  const clsName = (classes || []).find((c) => String(c.id) === String(clsId))?.name || "";
  const subName = (subjects || []).find((s) => s.id === subjectId)?.name || "";

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Class tests</h1>
          <p className="page-subtitle">Create one test paper for the whole class</p>
        </div>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}
      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Test created successfully.</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="class" className="form-label">Class</label>
            <select id="class" name="class" defaultValue={clsId} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">Select class</option>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="subject" className="form-label">Subject</label>
            <select id="subject" name="subject" defaultValue={subjectId} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">Select subject</option>
              {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Show topics
          </button>
        </form>
      </div>

      {clsId !== "" && subjectId && topicRows.length === 0 && (
        <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <h3 className="empty-state__title">No topics for {clsName} • {subName}</h3>
          <p className="empty-state__message">Add topics on the Topics page first.</p>
          <Link href="/topics" className="btn btn--primary" style={{ marginTop: 'var(--space-4)' }}>
            Add topics
          </Link>
        </div>
      )}

      {topicRows.length > 0 && (
        <>
          <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
            <div className="card-header">
              <h2 className="card-title">{TEST_TYPES.ai.label}: {clsName} · {subName}</h2>
            </div>
            <p className="text-muted">{TEST_TYPES.ai.description}</p>

            <form action={generateGroupTest}>
              <input type="hidden" name="class_id" value={clsId} />
              <input type="hidden" name="subject_id" value={subjectId} />
              <input type="hidden" name="mode" value="ai" />

              <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
                <label className="form-label">Topics to include</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', padding: 'var(--space-3) var(--space-4)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  {topicRows.map((t) => (
                    <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', cursor: 'pointer' }}>
                      <input type="checkbox" name="topic_ids" value={t.id} className="form-checkbox" />
                      <span>{t.sequence}. {t.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="ai_date" className="form-label">Date</label>
                  <input type="date" id="ai_date" name="date" defaultValue={todayIST()} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="ai_count" className="form-label">Questions</label>
                  <input type="number" id="ai_count" name="count" min="5" max="20" defaultValue={10} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="ai_marks" className="form-label">Total marks</label>
                  <input type="number" id="ai_marks" name="total_marks" min="1" max="200" defaultValue="10" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
              </div>

              <SubmitButton pendingText="Creating test… (AI may take up to a minute)" className="btn btn--primary btn--lg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                  <circle cx="12" cy="12" r="10"/>
                  <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
                Generate with AI
              </SubmitButton>
            </form>
          </div>

          <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
            <div className="card-header">
              <h2 className="card-title">{TEST_TYPES.manual.label}: {clsName} · {subName}</h2>
            </div>
            <p className="text-muted">{TEST_TYPES.manual.description}</p>

            <form action={createManualTest}>
              <input type="hidden" name="class_id" value={clsId} />
              <input type="hidden" name="subject_id" value={subjectId} />
              <input type="hidden" name="mode" value="manual" />

              <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="man_date" className="form-label">Date</label>
                  <input type="date" id="man_date" name="date" defaultValue={todayIST()} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="man_count" className="form-label">Questions</label>
                  <input type="number" id="man_count" name="count" min="1" max="30" defaultValue={10} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
                <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                  <label htmlFor="man_marks" className="form-label">Total marks</label>
                  <input type="number" id="man_marks" name="total_marks" min="1" max="200" defaultValue="10" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
              </div>

              <SubmitButton pendingText="Creating blank test…" className="btn btn--secondary btn--lg">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                  <path d="M2 3h20v20H2z"/>
                  <path d="M12 8v4l2 2"/>
                </svg>
                Create blank test
              </SubmitButton>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Previous class tests</h2>
            </div>
            {(tests || []).length === 0 ? (
              <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
                <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
                </svg>
                <h3 className="empty-state__title">No class tests yet</h3>
                <p className="empty-state__message">Create a test above and share with students.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {(tests || []).map((t) => (
                  <Link key={t.id} href={`/class-tests/${t.id}`} style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 'var(--space-4)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--surface-hover)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    textDecoration: 'none',
                    transition: 'box-shadow var(--transition-fast), border-color var(--transition-fast)',
                  }}
                    onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-md)'; e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = 'var(--border)'; }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontWeight: 600, fontSize: '1rem' }}>{t.title}</span>
                      <span className="text-muted" style={{ fontSize: '0.875rem' }}>{t.worksheet_date} · {t.subjects?.name || "General"}</span>
                    </div>
                    <span className="badge badge--neutral">Class test</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {(!clsId || !subjectId) && (
        <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 8v4l2 2"/>
          </svg>
          <h3 className="empty-state__title">Select class and subject</h3>
          <p className="empty-state__message">Choose a class and subject to create tests.</p>
        </div>
      )}
    </>
  );
}
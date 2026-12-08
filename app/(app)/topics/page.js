import { createClient } from "@/lib/supabase/server";
import { addTopic, deleteTopic } from "./actions";
import { addTopicsBulk } from "./actions-bulk";

export default async function Topics({ searchParams }) {
  const supabase = createClient();
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
  ]);
  const cls = searchParams?.class ?? "0";
  const sub = searchParams?.subject || subjects?.[0]?.id || "";
  const { data: topics } = sub
    ? await supabase.from("topics").select("*").eq("class_id", Number(cls)).eq("subject_id", sub).order("sequence")
    : { data: [] };
  const back = `/topics?class=${cls}&subject=${sub}`;

  const className = (classes || []).find(c => c.id === Number(cls))?.name || "";
  const subjectName = (subjects || []).find(s => s.id === sub)?.name || "";

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Topics</h1>
          <p className="page-subtitle">{sub ? `${subjectName} • ${className || 'Class'}` : 'Select class and subject'}</p>
        </div>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="class" className="form-label">Class</label>
            <select id="class" name="class" defaultValue={cls} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="subject" className="form-label">Subject</label>
            <select id="subject" name="subject" defaultValue={sub} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              {(subjects || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Show
          </button>
        </form>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">{sub ? `${className} • ${subjectName} Topics` : 'Select class and subject'}</h2>
        </div>
        {(topics || []).length === 0 ? (
          <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
            <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 0 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
            <h3 className="empty-state__title">
              {sub ? "No topics yet" : "Select class and subject"}
            </h3>
            <p className="empty-state__message">
              {sub ? "Add topics for this class and subject below." : "Choose a class and subject to manage topics."}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {(topics || []).map((t) => (
              <div key={t.id} style={{ padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: 500 }}>{t.sequence}. {t.name}</span>
                  {t.learning_objective && (
                    <p className="text-muted" style={{ margin: 'var(--space-1) 0 0 0', fontSize: '0.8125rem' }}>{t.learning_objective}</p>
                  )}
                </div>
                <form action={deleteTopic.bind(null, t.id, back)}>
                  <button type="submit" className="btn btn--ghost btn--sm" style={{ padding: 'var(--space-1) var(--space-2)' }} onClick={(e) => !confirm('Delete this topic?') && e.preventDefault()}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                      <line x1="10" y1="11" x2="10" y2="17"/>
                      <line x1="14" y1="11" x2="14" y2="17"/>
                    </svg>
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Add topic</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: 'var(--space-4)' }}>Topics go to the end of the teaching order.</p>
        <form action={addTopic}>
          <input type="hidden" name="class_id" value={cls} />
          <input type="hidden" name="subject_id" value={sub} />

          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="name" className="form-label">Topic name</label>
            <input id="name" name="name" required className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="chapter" className="form-label">Chapter (optional)</label>
            <input id="chapter" name="chapter" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="objective" className="form-label">Learning objective (optional)</label>
            <input id="objective" name="objective" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} placeholder="e.g. Students will be able to..." />
          </div>
          <button type="submit" className="btn btn--primary btn--lg">Add topic</button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Add many topics at once</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: 'var(--space-4)' }}>One topic per line, in teaching order. Use this to set up Classes 1–10.</p>
        <form action={addTopicsBulk}>
          <input type="hidden" name="class_id" value={cls} />
          <input type="hidden" name="subject_id" value={sub} />
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <textarea id="names" name="names" rows={6} className="form-textarea" placeholder="Topic one&#10;Topic two&#10;Topic three" />
          </div>
          <button type="submit" className="btn btn--teal btn--lg">Add all</button>
        </form>
      </div>
    </>
  );
}
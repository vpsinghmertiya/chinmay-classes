import { recordLearning, deleteRecord } from "@/app/(app)/students/[id]/learning-actions";
import { STATUS_LABEL, STATUS_COLOR, recommend } from "@/lib/progression";

const STATUS_BADGE = {
  learned: { label: "Mastered", className: "badge--success" },
  needs_practice: { label: "Needs practice", className: "badge--warning" },
  not_learned: { label: "Not learned", className: "badge--danger" },
  in_progress: { label: "In progress", className: "badge--info" },
  assigned: { label: "Assigned", className: "badge--primary" },
  completed: { label: "Completed", className: "badge--success" },
};

const Pill = ({ status }) => {
  const config = STATUS_BADGE[status] || { label: status, className: "badge--neutral" };
  return <span className={`badge ${config.className}`}>{config.label}</span>;
};

import Link from "next/link";
export default function SubjectCard({ studentId, subject, topics, progress, records, today, lastWorksheet }) {
  const tname = (id) => topics.find((t) => t.id === id)?.name || "—";
  const last = records[0];
  const rec = recommend(topics, progress, last);
  const six = records.filter((r) => r.record_date >= today.sixAgo);

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">{subject.name}</h2>
        <Link href={`/students/${studentId}/worksheet/${subject.id}`} className="btn btn--primary btn--sm">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-1)' }}>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
          </svg>
          Worksheet
        </Link>
      </div>

      {topics.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-8) var(--space-4)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <h3 className="empty-state__title">No topics yet</h3>
          <p className="empty-state__message">Add topics for this class on the Topics page.</p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', paddingBottom: 'var(--space-4)', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <span className="text-muted" style={{ fontSize: '0.875rem' }}>Last taught:</span>
              <span style={{ fontWeight: 500 }}>{last ? tname(last.topic_id) : "Nothing yet"}</span>
              {last && <Pill status={last.status} />}
            </div>
            {last?.teacher_assessment && (
              <div style={{ flex: 1, minWidth: 200 }}>
                <span className="text-muted" style={{ fontSize: '0.875rem' }}>Note:</span>
                <span style={{ marginLeft: 'var(--space-2)', fontSize: '0.875rem' }}>{last.teacher_assessment}</span>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center', marginBottom: 'var(--space-5)', paddingBottom: 'var(--space-4)', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span className="text-muted" style={{ fontSize: '0.875rem' }}>Recommended next:</span>
              <span style={{ fontWeight: 600 }}>{rec?.name || "—"}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span className="text-muted" style={{ fontSize: '0.875rem' }}>Previous worksheet:</span>
              {lastWorksheet ? (
                <Link href={`/worksheets/${lastWorksheet.id}`} style={{ fontWeight: 500 }}>
                  {lastWorksheet.title} · {lastWorksheet.worksheet_date}
                </Link>
              ) : (
                <span className="text-muted">None yet</span>
              )}
            </div>
          </div>

          <form action={recordLearning.bind(null, studentId, subject.id)}>
            <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
              <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
                <label htmlFor={`topic_${subject.id}`} className="form-label">Topic taught</label>
                <select
                  id={`topic_${subject.id}`}
                  name="topic_id"
                  defaultValue={rec?.id}
                  className="form-select"
                  style={{ paddingTop: '14px', paddingBottom: '14px' }}
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.sequence}. {t.name}{progress[t.id] ? ` (${STATUS_LABEL[progress[t.id].status]})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
                <label htmlFor={`status_${subject.id}`} className="form-label">Status</label>
                <select
                  id={`status_${subject.id}`}
                  name="status"
                  defaultValue="assigned"
                  className="form-select"
                  style={{ paddingTop: '14px', paddingBottom: '14px' }}
                >
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>

            <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
              <div className="form-group" style={{ flex: 1, minWidth: 120, marginBottom: 0 }}>
                <label htmlFor={`qdone_${subject.id}`} className="form-label">Questions done</label>
                <input type="number" id={`qdone_${subject.id}`} name="questions_completed" min="0" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
              <div className="form-group" style={{ minWidth: 100, marginBottom: 0 }}>
                <label htmlFor={`qtotal_${subject.id}`} className="form-label">Out of</label>
                <input type="number" id={`qtotal_${subject.id}`} name="questions_total" min="0" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
              <div className="form-group" style={{ minWidth: 140, marginBottom: 0 }}>
                <label htmlFor={`rdate_${subject.id}`} className="form-label">Date</label>
                <input type="date" id={`rdate_${subject.id}`} name="record_date" defaultValue={today.today} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
              <label htmlFor={`next_${subject.id}`} className="form-label">Next topic (leave Auto to follow the rules)</label>
              <select id={`next_${subject.id}`} name="next_topic_id" defaultValue="" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="">Auto: advance only if Learned</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.sequence}. {t.name}</option>)}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
              <label htmlFor={`note_${subject.id}`} className="form-label">Teacher's assessment (optional)</label>
              <input
                type="text"
                id={`note_${subject.id}`}
                name="note"
                placeholder="e.g. confuses b and d"
                className="form-input"
                style={{ paddingTop: '14px', paddingBottom: '14px' }}
              />
            </div>

            <button type="submit" className="btn btn--teal btn--full" style={{ maxWidth: 200 }}>
              Save record
            </button>
          </form>

          <div style={{ marginTop: 'var(--space-6)' }}>
            <h3 className="section-title">Last 6 days</h3>
            {six.length === 0 ? (
              <p className="text-muted" style={{ padding: 'var(--space-4)', textAlign: 'center' }}>No records in the last 6 days.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {six.map((r) => (
                  <div key={r.id} style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                        <span style={{ fontWeight: 500 }}>{r.record_date}</span>
                        <span>{tname(r.topic_id)}</span>
                        <Pill status={r.status} />
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.8125rem', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                        {r.questions_total != null && <span>{r.questions_completed ?? "?"}/{r.questions_total} done</span>}
                        <span>Next: {tname(r.next_topic_id)}</span>
                        {r.teacher_assessment && <span>{r.teacher_assessment}</span>}
                      </div>
                    </div>
                    <form action={deleteRecord.bind(null, studentId, r.id)}>
                      <button type="submit" className="btn btn--ghost btn--sm" style={{ padding: 'var(--space-1) var(--space-2)' }} aria-label="Delete record">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                          <line x1="10" y1="11" x2="10" y2="17"/>
                          <line x1="14" y1="11" x2="14" y2="17"/>
                        </svg>
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            )}

            <h3 className="section-title" style={{ marginTop: 'var(--space-6)' }}>Topic progress</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {topics.map((t) => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)' }}>
                  <span style={{ fontWeight: 500 }}>{t.sequence}. {t.name}</span>
                  {progress[t.id] ? <Pill status={progress[t.id].status} /> : <span className="badge badge--neutral">Not started</span>}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
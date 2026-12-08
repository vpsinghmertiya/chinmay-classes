import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { recommend, STATUS_LABEL } from "@/lib/progression";
import { recordClassProgress } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";

const STATUS_OPTIONS = [
  { value: "learned", label: "Learned" },
  { value: "in_progress", label: "In progress" },
  { value: "needs_practice", label: "Needs practice" },
  { value: "not_learned", label: "Not learned" },
  { value: "assigned", label: "Assigned" },
];

export default async function ClassProgress({ searchParams, params }) {
  const supabase = createClient();
  const clsId = searchParams?.class || (params?.id ? Number(params.id) : "");
  let q = supabase.from("classes").select("id,name").order("sort_order");
  if (clsId && clsId !== "") q = q.eq("id", Number(clsId));
  const [{ data: classes }, { data: subjects }, { data: topics }] = await Promise.all([
    q,
    supabase.from("subjects").select("*").order("name"),
    supabase.from("topics").select("id,name,class_id,subject_id,sequence").order("sequence"),
  ]);
  const subjectId = searchParams?.subject || (subjects?.[0]?.id || "");
  const selectedTopics = topics
    ? topics.filter((t) => t.subject_id === subjectId && t.class_id === (clsId ? Number(clsId) : 2)).sort((a, b) => a.sequence - b.sequence)
    : [];

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Class Progress</h1>
          <p className="page-subtitle">Record topic progress for the entire class at once</p>
        </div>
        <Link href="/" className="btn btn--ghost">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
            <line x1="19" y1="12" x2="5" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          Back to Dashboard
        </Link>
      </div>

      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Progress recorded successfully for all students in the selected class.</div>}
      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
            <label htmlFor="class" className="form-label">Class</label>
            <select id="class" name="class" defaultValue={clsId || ""} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">All classes</option>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
            <label htmlFor="subject" className="form-label">Subject</label>
            <select id="subject" name="subject" defaultValue={subjectId} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Show topics
          </button>
        </form>
      </div>

      {selectedTopics.length === 0 && (clsId || subjectId) && (
        <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <h3 className="empty-state__title">No topics found</h3>
          <p className="empty-state__message">
            {clsId && subjectId
              ? `No topics for the selected class and subject. Add them on the Topics page first.`
              : "Select a class and subject to view topics."}
          </p>
        </div>
      )}

      {selectedTopics.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Record class progress</h2>
          </div>
          <p className="text-muted" style={{ marginBottom: 'var(--space-5)' }}>
            This will create a learning record for <strong>every student</strong> in the selected class for the chosen topic.
          </p>
          <form action={recordClassProgress}>
            <input type="hidden" name="class_id" value={clsId || ""} />
            <input type="hidden" name="subject_id" value={subjectId} />

            <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
              <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
                <label htmlFor="cp_date" className="form-label">Date</label>
                <input type="date" id="cp_date" name="date" defaultValue={todayIST()} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
                <label htmlFor="cp_status" className="form-label">Status</label>
                <select id="cp_status" name="status" defaultValue="learned" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                  {STATUS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
              <label htmlFor="cp_topic" className="form-label">Topic taught today</label>
              <select id="cp_topic" name="topic_id" required className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="">Select a topic</option>
                {selectedTopics.map((t) => <option key={t.id} value={t.id}>{t.sequence}. {t.name}</option>)}
              </select>
            </div>

            <SubmitButton className="btn btn--primary btn--lg">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              Record for all students
            </SubmitButton>
          </form>
        </div>
      )}

      {!clsId && !subjectId && (
        <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
            <polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
          <h3 className="empty-state__title">Select class and subject</h3>
          <p className="empty-state__message">Choose a class and subject above to see available topics and record progress.</p>
        </div>
      )}
    </>
  );
}
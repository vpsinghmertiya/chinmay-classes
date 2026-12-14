import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteStudent } from "../actions";
import { addObservation } from "./learning-actions";
import SubjectCard from "@/components/SubjectCard";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { monthStatus, lastMonths, nextMonthStart, FEE_LABEL, FEE_COLOR, rupee, monthName } from "@/lib/fees";

// Test result colors
const TEST_COLORS = {
  excellent: { bg: "#d1fae5", border: "#10b981", text: "#059669" },
  good: { bg: "#a3e635", border: "#84cc16", text: "#65a30d" },
  average: { bg: "#f59e0b", border: "#d97706", text: "#b45309" },
  needs_improvement: { bg: "#f87171", border: "#dc2626", text: "#b91c1c" }
};

export default async function StudentProfile({ params, searchParams }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("students").select("*, classes(name), schools(name)").eq("id", params.id).maybeSingle();
  if (!s) notFound();
  const { data: ss } = await supabase.from("student_subjects").select("subjects(id,name)").eq("student_id", params.id);
  const subjects = (ss || []).map((x) => x.subjects).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  const ids = subjects.map((x) => x.id);
  const [{ data: topics }, { data: records }, { data: prog }, { data: obs }, { data: wsheets }] = await Promise.all([
    ids.length ? supabase.from("topics").select("id,subject_id,name,sequence").eq("class_id", s.class_id).in("subject_id", ids).order("sequence") : { data: [] },
    supabase.from("daily_learning_records").select("*").eq("student_id", params.id).order("record_date", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("student_topic_progress").select("topic_id,status").eq("student_id", params.id),
    supabase.from("teacher_observations").select("*, subjects(name)").eq("student_id", params.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("worksheets").select("id,subject_id,title,worksheet_date").eq("student_id", params.id).neq("status", "draft").order("created_at", { ascending: false }).limit(50),
  ]);
  const progress = Object.fromEntries((prog || []).map((p) => [p.topic_id, p]));
  const today = { today: todayIST(), sixAgo: daysAgoIST(5) };
  const curM = today.today.slice(0, 7);
  const [{ data: attM }, { data: pays }] = await Promise.all([
    supabase.from("attendance").select("status").eq("student_id", params.id).gte("attendance_date", curM + "-01").lt("attendance_date", nextMonthStart(curM)),
    supabase.from("fee_payments").select("*").eq("student_id", params.id).order("paid_on", { ascending: false }).limit(36),
  ]);
  const cnt = (st) => (attM || []).filter((a) => a.status === st).length;
  const months = lastMonths(curM, 6).map((m) => ({ m, ...monthStatus(s, pays || [], m) })).filter((r) => r.status !== "not_started");

  // FETCH TEST RESULTS
  const [{ data: testResultsRaw }, { data: weeklyTests }] = await Promise.all([
    supabase.from("test_results").select(`
      *,
      weekly_tests!inner(week_start, week_end, status),
      subjects!inner(name),
      topics!inner(name)
    `).eq("student_id", params.id).order("created_at", { ascending: false }),
    supabase.from("weekly_tests").select("id, week_start, week_end, status").eq("student_id", params.id).order("week_end", { ascending: false }),
  ]);

  // Build test result entries
  const testEntries = (testResultsRaw || []).map((result) => {
    const weekStart = result.weekly_tests?.week_start ? new Date(result.weekly_tests.week_start).toLocaleDateString() : "—";
    const weekEnd = result.weekly_tests?.week_end ? new Date(result.weekly_tests.week_end).toLocaleDateString() : "—";
    const testName = `Weekly Test (${weekStart}-${weekEnd})`;
    const subject = result.subjects?.name || "—";
    const topic = result.topics?.name || "—";
    const pct = result.marks_total > 0 ? Math.round((result.marks_obtained / result.marks_total) * 100) : 0;
    const performance = pct >= 80 ? "excellent" : pct >= 60 ? "good" : pct >= 40 ? "average" : "needs_improvement";

    return {
      id: `test-${result.id}`,
      type: "Test Result",
      date: weekEnd || "—",
      subject,
      activity: `${result.marks_obtained}/${result.marks_total} (${pct}%)`,
      remarks: `${testName} - ${performance}: ${result.marks_obtained} obtained out of ${result.marks_total} maximum`,
      performance
    };
  });

  return (
    <>
      <div style={{ fontSize: '0' }} /> {/* Placeholder for style */}
      <style>
        .test-result-entry { padding: var(--space-3); border-radius: var(--radius-md); margin-bottom: var(--space-3); }
        .test-result-entry excellent { background: #d1fae5; border: 1px solid #10b981; color: #059669; }
        .test-result-entry good { background: #a3e635; border: 1px solid #84cc16; color: #65a30d; }
        .test-result-entry average { background: #f59e0b; border: 1px solid #d97706; color: #b45309; }
        .test-result-entry needs_improvement { background: #f87171; border: 1px solid #dc2626; color: #b91c1c; }
      </style>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
          <div>
            <h1 className="page-title" style={{ marginBottom: 'var(--space-2)' }}>{s.name}</h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
              <span className="badge badge--info">{s.classes?.name}</span>
              <span className="badge badge--neutral">{s.learning_level}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <Link href={`/students/${s.id}/edit`} className="btn btn--secondary">Edit</Link>
            <Link href={`/students/${s.id}/report`} className="btn btn--primary">Progress report</Link>
            <form action={deleteStudent.bind(null, s.id)}>
              <button type="submit" className="btn btn--danger">
                Delete student
              </button>
            </form>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          <span>School: <span style={{ color: 'var(--text)', fontWeight: 500 }}>{s.schools?.name || "—"}</span></span>
          <span>Joined: <span style={{ color: 'var(--text)', fontWeight: 500 }}>{s.joining_date}</span></span>
          {s.monthly_fee && <span>Monthly fee: <span style={{ color: 'var(--text)', fontWeight: 500 }}>{rupee(s.monthly_fee)}</span></span>}
        </div>

        {s.notes && (
          <div style={{ marginTop: 'var(--space-4)', padding: 'var(--space-3) var(--space-4)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', fontSize: '0.875rem' }}>
            <span className="text-muted">Notes:</span> <span style={{ marginLeft: 'var(--space-2)' }}>{s.notes}</span>
          </div>
        )}

        {searchParams?.error && <div className="alert alert--danger" style={{ marginTop: 'var(--space-4)' }}>{searchParams.error}</div>}
        {searchParams?.saved && <div className="alert alert--success" style={{ marginTop: 'var(--space-4)' }}>Saved successfully.</div>}
      </div>

      {subjects.length === 0 && (
        <div className="card empty-state">
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <h3 className="empty-state__title">No subjects selected</h3>
          <p className="empty-state__message">Tap Edit and tick subjects to start tracking progress.</p>
          <Link href={`/students/${s.id}/edit`} className="btn btn--primary">Edit subjects</Link>
        </div>
      )}

      {subjects.map((sub) => (
        <SubjectCard
          key={sub.id}
          studentId={s.id}
          subject={sub}
          today={today}
          progress={progress}
          topics={(topics || []).filter((t) => t.subject_id === sub.id)}
          records={(records || []).filter((r) => r.subject_id === sub.id)}
          lastWorksheet={(wsheets || []).find((w) => w.subject_id === sub.id)}
        />
      ))}

      <div className="card" style={{ marginTop: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Attendance this month</h2>
          <Link href="/attendance" className="btn btn--ghost btn--sm">View all</Link>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-6)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#12805c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            <span><strong>{cnt("present")}</strong> Present</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b54708" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="21" x2="20" y2="21"/><line x1="4" y1="14" x2="20" y2="14"/><line x1="4" y1="7" x2="20" y2="7"/></svg>
            <span><strong>{cnt("late")}</strong> Late</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b42318" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            <span><strong>{cnt("absent")}</strong> Absent</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Fees <span className="text-muted" style={{ fontWeight: 400, fontSize: '0.875rem' }}>(monthly {rupee(s.monthly_fee || 0)})</span></h2>
          <Link href="/fees" className="btn btn--ghost btn--sm">Manage fees</Link>
        </div>
        {months.length === 0 ? (
          <p className="text-muted" style={{ textAlign: 'center', padding: 'var(--space-4)' }}>No fee months yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {months.map((r) => (
              <div key={r.m} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)' }}>
                <span style={{ fontWeight: 500 }}>{monthName(r.m)}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <span className="badge" style={{ background: `${FEE_COLOR[r.status]}15`, color: FEE_COLOR[r.status], border: `1px solid ${FEE_COLOR[r.status]}` }}>
                    {FEE_LABEL[r.status]}
                  </span>
                  {r.paid > 0 && <span className="text-muted">{rupee(r.paid)} paid</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Teacher's observations</h2>
        </div>
        <form action={addObservation.bind(null, s.id)} style={{ marginBottom: 'var(--space-5)' }}>
          <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
              <label htmlFor="obs_subject" className="form-label">Subject</label>
              <select id="obs_subject" name="subject_id" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="">General</option>
                {subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="obs_text" className="form-label">Observation</label>
            <textarea id="obs_text" name="observation" rows={2} required className="form-textarea" placeholder="Add your observation..." />
          </div>
          <button type="submit" className="btn btn--teal">Add observation</button>
        </form>

        {(obs || []).length === 0 ? (
          <p className="text-muted" style={{ textAlign: 'center', padding: 'var(--space-4)' }}>No observations recorded yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {(obs || []).map((o) => (
              <div key={o.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                  <span className="text-muted" style={{ fontSize: '0.8125rem' }}>{o.created_at.slice(0, 10)} · {o.subjects?.name || "General"}</span>
                </div>
                <p style={{ margin: 0, lineHeight: 1.6 }}>{o.observation}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TEST RESULTS SECTION */}
      {testEntries.length > 0 && (
        <div className="card" style={{ marginTop: 'var(--space-6)' }}>
          <div className="card-header">
            <h2 className="card-title">Test Results</h2>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {testEntries.map((entry) => (
              <div key={entry.id} className={`test-result-entry ${entry.performance}`} style={{ flex: 1, minWidth: '200px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-1)' }}>
                  <span>
                    <strong>{entry.subject}</strong> · {entry.activity}
                  </span>
                  <span className="text-muted small">{entry.date}</span>
                </div>
                <p style={{ margin: 0, lineHeight: 1.4, fontSize: '0.875rem' }}>{entry.remarks}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

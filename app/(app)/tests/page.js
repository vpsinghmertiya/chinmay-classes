import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { generateWeeklyTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";

const STATUS_CONFIG = {
  marked: { label: "Marked", className: "badge--success", icon: "check-circle" },
  generated: { label: "Needs marking", className: "badge--warning", icon: "clock" },
};

const STATUS_ICONS = {
  "check-circle": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
  clock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
};

export default async function Tests({ searchParams }) {
  const supabase = createClient();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams?.date || "") ? searchParams.date : todayIST();
  const [{ data: students }, { data: tests }] = await Promise.all([
    supabase.from("students").select("id,name,class_id,classes(name)").eq("active", true).order("name"),
    supabase.from("weekly_tests").select("*, students(name, classes(name))").order("week_end", { ascending: false }).limit(30),
  ]);
  const since = daysAgoIST(6);

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Weekly tests</h1>
          <p className="page-subtitle">Generate and manage weekly assessment tests</p>
        </div>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Generate a test</h2>
        </div>
        <p className="text-muted" style={{ marginBottom: 'var(--space-5)' }}>
          Reuses approved questions from the week&apos;s worksheets (last 7 days of topics). Sunday is test day by tradition, but you can generate any day.
        </p>
        <form action={generateWeeklyTest}>
          <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 220, marginBottom: 0 }}>
              <label htmlFor="student_id" className="form-label">Student</label>
              <select id="student_id" name="student_id" required defaultValue="" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="" disabled>Select student</option>
                {(students || []).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.classes?.name}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ minWidth: 180, marginBottom: 0 }}>
              <label htmlFor="date" className="form-label">Date (week containing this date)</label>
              <input type="date" id="date" name="date" defaultValue={date} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
            </div>
            <div className="form-group" style={{ minWidth: 120, marginBottom: 0 }}>
              <label htmlFor="count" className="form-label">Questions</label>
              <input type="number" id="count" name="count" min="5" max="20" defaultValue={10} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <SubmitButton pendingText="Generating test…" className="btn btn--primary btn--lg">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
              </svg>
              Generate test
            </SubmitButton>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Recent tests</h2>
        </div>
        {(tests || []).length === 0 ? (
          <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
            <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10 9 9 9 8 9"/>
            </svg>
            <h3 className="empty-state__title">No tests yet</h3>
            <p className="empty-state__message">Generate your first weekly test above.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {(tests || []).map((t) => {
              const config = STATUS_CONFIG[t.status] || { label: t.status, className: "badge--neutral", icon: "circle" };
              return (
                <Link
                  key={t.id}
                  href={`/tests/${t.id}/mark`}
                  style={{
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
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                      <span style={{ fontWeight: 600, fontSize: '1rem' }}>{t.students?.name}</span>
                      {t.students?.classes?.name && <span className="badge badge--neutral">{t.students.classes.name}</span>}
                    </div>
                    <span className="text-muted" style={{ fontSize: '0.875rem' }}>Week {t.week_start} → {t.week_end}</span>
                  </div>
                  <span className={`badge ${config.className}`} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
                    {STATUS_ICONS[config.icon]}
                    {config.label}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST, isSundayIST } from "@/lib/dates";
import { monthStatus } from "@/lib/fees";

export default async function Dashboard({ searchParams }) {
  const supabase = createClient();
  const today = todayIST();
  const q = (searchParams?.q || "").trim();
  const [{ data: students }, { data: classes }, todayWork, rev, ready, pend, absent, fs, fp] = await Promise.all([
    supabase.from("students").select("id,name,class_id,schools(name)").eq("active", true).order("name"),
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("daily_learning_records").select("id", { count: "exact", head: true }).eq("record_date", today),
    supabase.from("student_topic_progress").select("student_id").in("status", ["needs_practice", "not_learned"]),
    supabase.from("student_topic_progress").select("student_id").eq("status", "learned"),
    supabase.from("daily_learning_records").select("id", { count: "exact", head: true }).in("status", ["assigned", "completed"]),
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("attendance_date", today).eq("status", "absent"),
    supabase.from("students").select("id,monthly_fee,joining_date").eq("active", true),
    supabase.from("fee_payments").select("student_id,amount,fee_month").eq("fee_month", today.slice(0, 7) + "-01"),
  ]);
  const all = students || [];
  const shown = q ? all.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())) : all;
  const uniq = (r) => new Set((r.data || []).map((x) => x.student_id)).size;
  const byClass = (classes || []).map((c) => ({ ...c, list: shown.filter((s) => s.class_id === c.id) })).filter((c) => c.list.length);
  const isSunday = isSundayIST();
  const feesPending = (fs.data || []).filter((st) => ["unpaid", "partial"].includes(monthStatus(st, fp.data || [], today.slice(0, 7)).status)).length;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Welcome back. Here&apos;s what&apos;s happening today.</p>
        </div>
      </div>

      <div className="stat-grid">
        <Link href="/students" className="stat-card stat-card--primary" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{all.length}</span>
          <span className="stat-card__label">Total students</span>
        </Link>
        <Link href="/daily-learning" className="stat-card stat-card--teal" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{todayWork.count ?? 0}</span>
          <span className="stat-card__label">Today's Classwork</span>
        </Link>
        <Link href="/topics" className="stat-card stat-card--warning" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{uniq(rev)}</span>
          <span className="stat-card__label">Need revision</span>
        </Link>
        <Link href="/topics" className="stat-card stat-card--success" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{uniq(ready)}</span>
          <span className="stat-card__label">Mastered topics</span>
        </Link>
        <Link href="/daily-learning" className="stat-card stat-card--info" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{pend.count ?? 0}</span>
          <span className="stat-card__label">Pending work</span>
        </Link>
        <Link href="/tests" className={`stat-card ${isSunday ? 'stat-card--success' : 'stat-card--neutral'}`} style={{ textDecoration: 'none', textAlign: 'center' }}>
          <span className="stat-card__value">{isSunday ? "Test day" : "—"}</span>
          <span className="stat-card__label">Weekly test</span>
        </Link>
        <Link href="/attendance" className="stat-card stat-card--danger" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{absent.count ?? 0}</span>
          <span className="stat-card__label">Absent today</span>
        </Link>
        <Link href="/fees" className="stat-card stat-card--warning" style={{ textDecoration: "none" }}>
          <span className="stat-card__value">{feesPending}</span>
          <span className="stat-card__label">Fees pending</span>
        </Link>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
            <label htmlFor="q" className="form-label">Quick student search</label>
            <input
              type="text"
              id="q"
              name="q"
              defaultValue={q}
              placeholder="Type a name..."
              className="form-input"
              style={{ paddingTop: '14px', paddingBottom: '14px' }}
            />
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
              Search
            </button>
            <Link href="/students" className="btn btn--primary" style={{ display: 'flex', alignItems: 'center', height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
              Generate today&apos;s classwork
            </Link>
          </div>
        </form>
      </div>

      {all.length === 0 && (
        <div className="card empty-state">
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <h3 className="empty-state__title">No students yet</h3>
          <p className="empty-state__message">Get started by adding your first student.</p>
          <Link href="/students/new" className="btn btn--primary">Add your first student</Link>
        </div>
      )}

      {byClass.map((c) => (
        <div className="card" key={c.id}>
          <div className="card-header">
            <h2 className="card-title">{c.name} <span className="text-muted" style={{ fontWeight: 400, fontSize: '0.875rem' }}>({c.list.length})</span></h2>
            <Link href={`/students?class=${c.id}`} className="btn btn--ghost btn--sm">View all</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {c.list.map((s) => (
              <Link
                key={s.id}
                href={`/students/${s.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 'var(--space-3) var(--space-1)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text)',
                  textDecoration: 'none',
                  transition: 'background var(--transition-fast)',
                }}
              >
                <div>
                  <span style={{ fontWeight: 500 }}>{s.name}</span>
                  {s.schools?.name && (
                    <span className="text-muted" style={{ marginLeft: 'var(--space-2)', fontSize: '0.8125rem' }}>{s.schools.name}</span>
                  )}
                </div>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { saveAttendance } from "./actions";
import SubmitButton from "@/components/SubmitButton";

const STATUS_CONFIG = {
  present: { label: "Present", icon: "check-circle", color: "#12805c" },
  absent: { label: "Absent", icon: "x-circle", color: "#b42318" },
  late: { label: "Late", icon: "clock", color: "#b54708" },
};

const STATUS_ICONS = {
  "check-circle": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>,
  "x-circle": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  clock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
};

export default async function Attendance({ searchParams }) {
  const supabase = createClient();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams?.date || "") ? searchParams.date : todayIST();
  const cls = searchParams?.class ?? "";
  let q = supabase.from("students").select("id,name,class_id,classes(name)").eq("active", true).order("name");
  if (cls !== "") q = q.eq("class_id", Number(cls));
  const [{ data: classes }, { data: students }, { data: att }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    q,
    supabase.from("attendance").select("student_id,status").eq("attendance_date", date),
  ]);
  const existing = Object.fromEntries((att || []).map((a) => [a.student_id, a.status]));
  const marked = (students || []).filter((s) => existing[s.id]).length;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Attendance</h1>
          <p className="page-subtitle">Mark attendance for {date}</p>
        </div>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}
      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Attendance saved successfully.</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
            <label htmlFor="date" className="form-label">Date</label>
            <input type="date" id="date" name="date" defaultValue={date} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>
          <div className="form-group" style={{ minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="class" className="form-label">Class</label>
            <select id="class" name="class" defaultValue={cls} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">All classes</option>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Show
          </button>
        </form>
      </div>

      {(students || []).length === 0 ? (
        <div className="card empty-state">
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <h3 className="empty-state__title">No students found</h3>
          <p className="empty-state__message">No active students match the selected class.</p>
        </div>
      ) : (
        <form className="card" action={saveAttendance.bind(null, date)}>
          <div style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-4)', background: 'var(--info-bg)', borderRadius: 'var(--radius-md)', border: '1px solid var(--info-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: '0.875rem', color: 'var(--info)' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
              <span>{marked} of {(students || []).length} already marked for {date}. Unmarked students default to <strong>Present</strong> — adjust absentees, then save.</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {(students || []).map((s) => (
              <div
                key={s.id}
                style={{
                  padding: 'var(--space-4)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--surface-hover)',
                  border: '1px solid var(--border)',
                  transition: 'box-shadow var(--transition-fast), border-color var(--transition-fast)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{s.name}</span>
                    {s.classes?.name && <span className="badge badge--neutral" style={{ marginLeft: 'var(--space-2)', fontSize: '0.75rem' }}>{s.classes.name}</span>}
                  </div>
                </div>

                <div className="radio-group" role="radiogroup" aria-label={`Attendance status for ${s.name}`}>
                  {Object.entries(STATUS_CONFIG).map(([value, config]) => (
                    <label
                      key={value}
                      className="radio-label"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        padding: 'var(--space-3) var(--space-4)',
                        borderRadius: 'var(--radius-md)',
                        border: `2px solid ${existing[s.id] === value ? config.color : 'var(--border)'}`,
                        background: existing[s.id] === value ? `${config.color}10` : 'transparent',
                        cursor: 'pointer',
                        transition: 'all var(--transition-fast)',
                        flex: 1,
                        textAlign: 'center',
                      }}
                    >
                      <input
                        type="radio"
                        name={`s_${s.id}`}
                        value={value}
                        defaultChecked={(existing[s.id] || "present") === value}
                        className="form-radio"
                        style={{ width: 20, height: 20, accentColor: config.color }}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 500, color: existing[s.id] === value ? config.color : 'var(--text)' }}>
                        {STATUS_ICONS[config.icon]}
                        {config.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 'var(--space-6)', display: 'flex', justifyContent: 'flex-end' }}>
            <SubmitButton pendingText="Saving…" className="btn btn--primary btn--lg">
              Save attendance
            </SubmitButton>
          </div>
        </form>
      )}
    </>
  );
}
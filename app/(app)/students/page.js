import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Students({ searchParams }) {
  const supabase = createClient();
  const q = (searchParams?.q || "").trim();
  const cls = searchParams?.class || "";
  const school = searchParams?.school || "";
  const [{ data: classes }, { data: schools }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("schools").select("*").order("name"),
  ]);
  let query = supabase.from("students").select("id,name,class_id,learning_level,classes(name),schools(name)").eq("active", true).order("name");
  if (q) query = query.ilike("name", `%${q.replace(/[%,]/g, "")}%`);
  if (cls !== "") query = query.eq("class_id", Number(cls));
  if (school) query = query.eq("school_id", school);
  const { data: students, error } = await query;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Students</h1>
          <p className="page-subtitle">Manage your student directory</p>
        </div>
        <Link href="/students/new" className="btn btn--primary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add student
        </Link>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
            <label htmlFor="q" className="form-label">Search name</label>
            <input type="text" id="q" name="q" defaultValue={q} placeholder="Name" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>
          <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
            <label htmlFor="class" className="form-label">Class</label>
            <select id="class" name="class" defaultValue={cls} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">All classes</option>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
            <label htmlFor="school" className="form-label">School</label>
            <select id="school" name="school" defaultValue={school} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">All schools</option>
              {(schools || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
              Filter
            </button>
            {(q || cls || school) && (
              <Link href="/students" className="btn btn--outline" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
                Clear
              </Link>
            )}
          </div>
        </form>
      </div>

      {error && <div className="alert alert--danger">{error.message}</div>}

      <div className="card">
        {(students || []).length === 0 ? (
          <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
            <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            <h3 className="empty-state__title">No students found</h3>
            <p className="empty-state__message">Try adjusting your filters or add a new student.</p>
            <Link href="/students/new" className="btn btn--primary">Add student</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {(students || []).map((s) => (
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
                  borderBottom: '1px solid var(--border)',
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                    <span style={{ fontWeight: 500, fontSize: '1rem' }}>{s.name}</span>
                    {s.classes?.name && <span className="badge badge--info">{s.classes.name}</span>}
                  </div>
                  <span className="text-muted" style={{ fontSize: '0.875rem' }}>
                    {s.schools?.name || "No school assigned"}
                    {s.learning_level && <span style={{ marginLeft: 'var(--space-3)' }}> · {s.learning_level}</span>}
                  </span>
                </div>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
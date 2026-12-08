import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import Link from "next/link";

const EXPORT_TABS = [
  { label: "Academic Reports", icon: "book", description: "Per-student progress reports with charts and recommendations." },
  { label: "Data Exports", icon: "database", description: "Download data for backup or external analysis." },
  { label: "Printable Reports", icon: "printer", description: "Formatted reports ready for printing." },
];

const ICONS = {
  "book": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>,
  "database": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><path d="M4 14v2"/><path d="M20 14v2"/><path d="M4 10v2"/><path d="M20 10v2"/></svg>,
  "printer": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 15 10 15 10 9"/><path d="M10 9v6"/><path d="M14 9v6"/><polyline points="14 9 14 15"/><path d="M4 5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg>,
};

export default async function Reports({ searchParams }) {
  const supabase = createClient();
  const [{ data: students }, { data: dues }] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("monthly_dues").select("id", { count: "exact", head: true }),
  ]);

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Reports & Exports</h1>
          <p className="page-subtitle">Generate and export reports</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card stat-card--primary">
          <span className="stat-card__value">{students?.count ?? 0}</span>
          <span className="stat-card__label">Active students</span>
        </div>
        <div className="stat-card stat-card--info">
          <span className="stat-card__value">{dues?.count ?? 0}</span>
          <span className="stat-card__label">Fee records</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Academic Reports</h2>
        </div>
        <p className="text-muted">{EXPORT_TABS[0].description}</p>
        <Link href="/students" className="btn btn--primary" style={{ marginTop: 'var(--space-4)', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          {EXPORT_TABS[0].icon}
          Go to Students
        </Link>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Data Exports</h2>
        </div>
        <p className="text-muted">{EXPORT_TABS[1].description}</p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
          <form action="/reports/actions" style={{ display: 'inline' }}>
            <input type="hidden" name="type" value="students" />
            <input type="hidden" name="format" value="csv" />
            <button type="submit" className="btn btn--secondary btn--sm">Export Students (CSV)</button>
          </form>

          <form action="/reports/actions" style={{ display: 'inline' }}>
            <input type="hidden" name="type" value="students" />
            <input type="hidden" name="format" value="json" />
            <button type="submit" className="btn btn--secondary btn--sm">Export Students (JSON)</button>
          </form>

          <form action="/reports/actions" style={{ display: 'inline' }}>
            <input type="hidden" name="type" value="fees" />
            <input type="hidden" name="format" value="csv" />
            <button type="submit" className="btn btn--secondary btn--sm">Export Fees (CSV)</button>
          </form>

          <form action="/reports/actions" style={{ display: 'inline' }}>
            <input type="hidden" name="type" value="expenses" />
            <button type="submit" className="btn btn--secondary btn--sm">Export Expenses (CSV)</button>
          </form>

          <form action="/reports/actions" style={{ display: 'inline' }}>
            <input type="hidden" name="type" value="backup" />
            <button type="submit" className="btn btn--primary btn--sm">Full Backup (JSON)</button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Printable Reports</h2>
        </div>
        <p className="text-muted">Formatted reports ready for printing</p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
          <Link href="/reports/class-summary" className="btn btn--teal btn--sm">
            {EXPORT_TABS[2].icon}
            Class Fee Summary (Printable)
          </Link>
        </div>

        <p className="text-muted" style={{ marginTop: 'var(--space-6)' }}>
          Per-student fee and academic reports are available inside each student's profile.
        </p>
      </div>
    </>
  );
}
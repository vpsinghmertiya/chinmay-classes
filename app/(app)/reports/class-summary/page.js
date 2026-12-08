import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { rupee } from "@/lib/fees";
import PrintButton from "@/components/PrintButton";
import Link from "next/link";

const STATUS_BADGE = {
  paid: { label: "Paid", className: "badge--success" },
  partial: { label: "Partial", className: "badge--warning" },
  unpaid: { label: "Unpaid", className: "badge--danger" },
  overdue: { label: "Overdue", className: "badge--danger" },
  advance: { label: "Advance", className: "badge--info" },
  not_due: { label: "Not due", className: "badge--neutral" },
  no_due: { label: "No due", className: "badge--neutral" },
};

export default async function ClassFeeSummary({ searchParams }) {
  const supabase = createClient();
  const month = /^\d{4}-\d{2}$/.test(searchParams?.month || "") ? searchParams.month : todayIST().slice(0, 7);

  const [{ data: classes }, { data: students }, { data: dues }, { data: payments }] = await Promise.all([
    supabase.from("classes").select("id,name").order("name"),
    supabase.from("students").select("id,name,class_id,active").order("name"),
    supabase.from("monthly_dues").select("student_id,amount,status").eq("due_month", month + "-01"),
    supabase.from("fee_payments").select("student_id,amount").gte("fee_month", month + "-01").lt("fee_month", month + "-02"),
  ]);

  const dueByStudent = Object.fromEntries((dues || []).map((d) => [d.student_id, d]));
  const paidByStudent = (payments || []).reduce((acc, p) => {
    acc[p.student_id] = (acc[p.student_id] || 0) + Number(p.amount);
    return acc;
  }, {});

  const groups = (classes || []).map((c) => {
    const roster = (students || []).filter((s) => s.class_id === c.id);
    const rows = roster.map((s) => {
      const d = dueByStudent[s.id] || { amount: 0, status: "no_due" };
      const paid = paidByStudent[s.id] || 0;
      return { s, amount: Number(d.amount || 0), paid, status: d.status };
    }).filter((r) => r.status !== "no_due" || r.paid > 0);
    return {
      c,
      rows,
      due: rows.reduce((a, r) => a + r.amount, 0),
      collected: rows.reduce((a, r) => a + Math.min(r.paid, r.amount || r.paid), 0),
    };
  }).filter((g) => g.rows.length > 0);

  const totalDue = groups.reduce((a, g) => a + g.due, 0);
  const totalCollected = groups.reduce((a, g) => a + g.collected, 0);

  return (
    <>
      <p className="noprint" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <a href="/reports" style={{ color: 'var(--teal)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          Reports
        </a>
        <span style={{ color: 'var(--text-muted)' }}>&bull;</span>
        <span>Class Fee Summary</span>
      </p>

      <form method="get" className="card form-row" style={{ marginBottom: 'var(--space-6)', alignItems: 'end' }}>
        <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
          <label htmlFor="month" className="form-label">Month</label>
          <input type="month" id="month" name="month" defaultValue={month} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
        </div>
        <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
          Apply
        </button>
      </form>

      <div className="card">
        <div style={{ textAlign: 'center' }}>
          <p style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--navy)', margin: 0, letterSpacing: '.08em' }}>CHINMAY CLASSES</p>
          <p style={{ fontSize: '1rem', margin: '4px 0 12px', color: 'var(--text-secondary)' }}>Class Fee Summary — {month}</p>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>Generated {todayIST()} · Total due {rupee(totalDue)} · Collected {rupee(totalCollected)}</p>
        </div>
      </div>

      {groups.length === 0 && (
        <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
          <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="4" width="20" height="16" rx="2" ry="2"/>
            <line x1="1" y1="10" x2="23" y2="10"/>
          </svg>
          <h3 className="empty-state__title">No dues generated</h3>
          <p className="empty-state__message">Generate dues from the Fees page first.</p>
        </div>
      )}

      {groups.map((g) => (
        <div className="card" key={g.c.id}>
          <h2 style={{ margin: 0, marginBottom: 'var(--space-4)' }}>{g.c.name}</h2>

          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th style={{ textAlign: 'right' }}>Due</th>
                  <th style={{ textAlign: 'right' }}>Paid</th>
                  <th style={{ textAlign: 'right' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.s.id}>
                    <td style={{ fontWeight: 500 }}>{r.s.name}</td>
                    <td style={{ textAlign: 'right' }}>{rupee(r.amount)}</td>
                    <td style={{ textAlign: 'right' }}>{rupee(r.paid)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`badge ${STATUS_BADGE[r.status]?.className || 'badge--neutral'}`}>
                        {STATUS_BADGE[r.status]?.label || r.status}
                      </span>
                    </td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700, borderTop: '2px solid var(--border)' }}>
                  <td>Total</td>
                  <td style={{ textAlign: 'right' }}>{rupee(g.due)}</td>
                  <td style={{ textAlign: 'right' }}>{rupee(g.collected)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="card noprint" style={{ marginTop: 'var(--space-6)' }}>
        <PrintButton />
      </div>
    </>
  );
}
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { nextMonthStart } from "@/lib/fees";
import { addExpense, deleteExpense } from "./actions";

const METHOD_CONFIG = {
  cash: { label: "Cash", icon: "wallet" },
  upi: { label: "UPI", icon: "smartphone" },
  bank: { label: "Bank Transfer", icon: "bank" },
  other: { label: "Other", icon: "more-horizontal" },
};

const ICONS = {
  "wallet": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="18" rx="2" ry="2"/><path d="M12 11v5"/><path d="M12 16v2"/><path d="M5 7h14"/></svg>,
  "smartphone": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><path d="M14 10h4"/><path d="M10 18v2a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-1a1 1 0 0 1 0-2"/></svg>,
  "bank": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><path d="M2 10h20"/><path d="M2 14h20"/></svg>,
  "more-horizontal": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12" y2="16"/></svg>,
};

const DEFAULT_CATEGORIES = ["Rent", "Electricity", "Stationery", "Salaries", "Transport", "Maintenance", "Other"];

export default async function Expenses({ searchParams }) {
  const supabase = createClient();
  const month = /^\d{4}-\d{2}$/.test(searchParams?.month || "") ? searchParams.month : todayIST().slice(0, 7);
  const [{ data: categories }, { data: expenses }] = await Promise.all([
    supabase.from("expenses").select("category").order("category"),
    supabase.from("expenses").select("*").gte("expense_date", month + "-01").lt("expense_date", nextMonthStart(month)).order("expense_date", { ascending: false }),
  ]);

  const uniqueCategories = [...new Set((categories || []).map(c => c.category))];
  const catStats = (expenses || []).reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + Number(e.amount);
    return acc;
  }, {});

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle">{month}</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
            <label htmlFor="month" className="form-label">Month</label>
            <input type="month" id="month" name="month" defaultValue={month} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>
          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Apply
          </button>
        </form>
      </div>

      <div className="stat-grid" style={{ marginBottom: 'var(--space-6)' }}>
        {(Object.keys(catStats) || []).map(cat => (
          <div className="stat-card stat-card--primary" key={cat}>
            <span className="stat-card__value">₹{catStats[cat].toLocaleString("en-IN")}</span>
            <span className="stat-card__label">{cat}</span>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Add expense</h2>
        </div>
        <form action={addExpense}>
          <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
              <label htmlFor="category" className="form-label">Category</label>
              <select id="category" name="category" required className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="">New category...</option>
                {DEFAULT_CATEGORIES.filter(c => !uniqueCategories.includes(c)).map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
                {uniqueCategories.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
              <label htmlFor="amount" className="form-label">Amount (₹)</label>
              <input id="amount" name="amount" type="number" min="1" step="any" required className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
              <label htmlFor="expense_date" className="form-label">Date</label>
              <input id="expense_date" name="expense_date" type="date" defaultValue={todayIST()} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
            </div>
          </div>

          <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
              <label htmlFor="payment_method" className="form-label">Payment method</label>
              <select id="payment_method" name="payment_method" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
              <label htmlFor="description" className="form-label">Description</label>
              <input id="description" name="description" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} placeholder="e.g. Office supplies" />
            </div>
          </div>

          <button type="submit" className="btn btn--primary btn--lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
              <polyline points="12 5 12 20 20 20"/>
              <path d="M12 5v15"/>
            </svg>
            Add expense
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Expenses for {month}</h2>
        </div>
        {(expenses || []).length === 0 ? (
          <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
            <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="3" x2="21" y2="21"/>
              <path d="M3 9v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9"/>
            </svg>
            <h3 className="empty-state__title">No expenses this month</h3>
            <p className="empty-state__message">Record an expense above to track your spending.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {(expenses || []).map((e) => (
              <div key={e.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <span style={{ fontWeight: 600 }}>{e.category}</span>
                  <br />
                  <span className="text-muted" style={{ fontSize: '0.875rem' }}>{e.description || "—"} · {e.expense_date}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: '0.875rem' }}>
                    <span>₹{e.amount.toLocaleString("en-IN")}</span>
                    {ICONS[METHOD_CONFIG[e.payment_method]?.icon] || ICONS["other"].icon}
                    <span className="text-muted">{e.payment_method}</span>
                  </div>
                  <form action={deleteExpense.bind(null, e.id)}>
                    <button type="submit" className="btn btn--ghost btn--sm" style={{ padding: 'var(--space-1) var(--space-2)' }} onClick={(e) => !confirm('Delete this expense?') && e.preventDefault()}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
                        <line x1="10" y1="11" x2="10" y2="17"/>
                        <line x1="14" y1="11" x2="14" y2="17"/>
                      </svg>
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
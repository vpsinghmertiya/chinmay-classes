
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { FEE_LABEL, FEE_COLOR, rupee } from "@/lib/fees";
import { addPayment, deletePayment, generateDues, allocatePayment, reversePayment, printReceipt, updateFeeConfig } from "./actions";

const TABS = [
  { value: "dues", label: "Dues Ledger", icon: "list-checks" },
  { value: "payments", label: "Payments", icon: "credit-card" },
  { value: "advances", label: "Advances", icon: "arrow-up-circle" },
  { value: "config", label: "Settings", icon: "settings" },
];

const ICONS = {
  "list-checks": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="9" y1="11" x2="9" y2="20"/><line x1="15" y1="11" x2="15" y2="20"/><line x1="3" y1="11" x2="21" y2="11"/></svg>,
  "credit-card": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  "arrow-up-circle": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="16 12 12 8 8 12"/><line x1="12" y1="16" x2="12" y2="8"/></svg>,
  settings: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15.4a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
};

export default async function Fees({ searchParams }) {
  const supabase = createClient();
  const month = /^\d{4}-\d{2}$/.test(searchParams?.month || "") ? searchParams.month : todayIST().slice(0, 7);
  const tab = searchParams?.tab || "dues";
  const onlyDue = searchParams?.due === "1";

  let students = [], payments = [], dues = [], config = null;

  try {
    const [{ data: s }, { data: p }, { data: d }, { data: c }] = await Promise.all([
      supabase.from("students").select("id,name,monthly_fee,joining_date,classes(name)").eq("active", true).order("name"),
      supabase.from("fee_payments").select("*").eq("fee_month", month + "-01").order("paid_on"),
      supabase.from("monthly_dues").select("*").eq("due_month", month + "-01").order("status"),
      supabase.from("fee_config").select("*").maybeSingle(),
    ]);

    students = s || [];
    payments = p || [];
    dues = d || [];
    config = c || null;
  } catch (err) {
    console.error("Fees load error:", err);
  }

  // A due is paid by its allocations, not by the payment's selected billing month.
  // One payment may be allocated to an older month, so summing fee_payments here is misleading.
  let allocations = [];

  if (dues.length) {
    const { data: allocationRows, error: allocationError } = await supabase
      .from("payment_allocations")
      .select("monthly_due_id, amount")
      .in("monthly_due_id", dues.map((d) => d.id));

    if (allocationError) console.error("Fee allocations load error:", allocationError);
    allocations = allocationRows || [];
  }

  const all = (students || []).map((s) => {
    const d = (dues || []).find((d) => d.student_id === s.id) || { amount: 0, status: "not_due" };

    const paid = d.id
      ? allocations.filter((a) => a.monthly_due_id === d.id).reduce((sum, a) => sum + Number(a.amount), 0)
      : 0;

    return { s, ...d, paid, balance: Math.max(0, Number(d.amount) - paid) };
  });

  const billed = all.filter((r) => ["paid", "partial", "unpaid", "overdue", "advance"].includes(r.status));
  const due = billed.reduce((a, r) => a + Number(r.amount || 0), 0);
  const collected = billed.reduce((a, r) => a + Math.min(Number(r.paid || 0), Number(r.amount || 0)), 0);
  const pending = billed.filter((r) => r.status !== "paid").length;

  const rows = all
    .filter((r) => r.status !== "not_due")
    .filter((r) => !onlyDue || ["unpaid", "partial", "overdue", "advance"].includes(r.status));

  const STATUS_BADGE = {
    paid: { label: "Paid", className: "badge--success" },
    partial: { label: "Partial", className: "badge--warning" },
    unpaid: { label: "Unpaid", className: "badge--danger" },
    overdue: { label: "Overdue", className: "badge--danger" },
    advance: { label: "Advance", className: "badge--info" },
    not_due: { label: "Not due", className: "badge--neutral" },
  };

  const formatMonth = (m) => {
    const [year, mon] = m.split("-");
    return new Date(year, mon - 1).toLocaleString("default", { month: "long", year: "numeric" });
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h1 className="page-title">Fees & Dues Ledger</h1>
          <p className="page-subtitle">{formatMonth(month)}</p>
        </div>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-6)' }}>{searchParams.error}</div>}
      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: 'var(--space-6)' }}>Saved successfully.</div>}

      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <form className="form-row" method="get" style={{ alignItems: 'end', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
            <label htmlFor="month" className="form-label">Month</label>
            <input type="month" id="month" name="month" defaultValue={month} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
          </div>

          <div className="form-group" style={{ minWidth: 180, marginBottom: 0 }}>
            <label htmlFor="tab" className="form-label">View</label>
            <select id="tab" name="tab" defaultValue={tab} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              {TABS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>

          <div className="form-group" style={{ minWidth: 200, marginBottom: 0 }}>
            <label htmlFor="due" className="form-label">Show</label>
            <select id="due" name="due" defaultValue={onlyDue ? "1" : ""} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
              <option value="">Everyone</option>
              <option value="1">Only unpaid / part paid</option>
            </select>
          </div>

          <button type="submit" className="btn btn--secondary" style={{ height: 'fit-content', paddingTop: '14px', paddingBottom: '14px' }}>
            Apply
          </button>
        </form>
      </div>

      <form action={generateDues} style={{ marginBottom: 'var(--space-6)' }}>
        <input type="hidden" name="month" value={month + "-01"} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <button type="submit" className="btn btn--teal">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-2)' }}>
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Generate dues for {formatMonth(month)}
          </button>
          <span className="text-muted" style={{ fontSize: '0.875rem' }}>Creates fee records for all active students (safe to re-run).</span>
        </div>
      </form>

      <div className="stat-grid">
        <div className="stat-card stat-card--primary">
          <span className="stat-card__value">{rupee(Number(due) || 0)}</span>
          <span className="stat-card__label">Total Dues</span>
        </div>

        <div className="stat-card stat-card--success">
          <span className="stat-card__value">{rupee(Number(collected) || 0)}</span>
          <span className="stat-card__label">Collected</span>
        </div>

        <div className="stat-card stat-card--warning">
          <span className="stat-card__value">{rupee(Math.max(0, Number(due) - Number(collected)))}</span>
          <span className="stat-card__label">Outstanding</span>
        </div>

        <div className="stat-card stat-card--danger">
          <span className="stat-card__value">{pending}</span>
          <span className="stat-card__label">Students Pending</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" role="tablist" aria-label="Fee views">
        {TABS.map((t) => (
          <a
            key={t.value}
            href={`/fees?month=${month}&tab=${t.value}${onlyDue ? "&due=1" : ""}`}
            role="tab"
            aria-selected={tab === t.value}
            aria-controls={`panel-${t.value}`}
            id={`tab-${t.value}`}
            className={`tab ${tab === t.value ? "tab--active" : ""}`}
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
          >
            {ICONS[t.icon]}
            <span style={{ marginLeft: 'var(--space-2)' }}>{t.label}</span>
          </a>
        ))}
      </div>

      {/* DUES LEDGER TAB */}
      {tab === "dues" && (
        <div id="panel-dues" role="tabpanel" aria-labelledby="tab-dues">
          {rows.length === 0 ? (
            <div className="card empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
              <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
                <line x1="1" y1="10" x2="23" y2="10"/>
              </svg>
              <h3 className="empty-state__title">No dues this month</h3>
              <p className="empty-state__message">Generate dues first, then record payments below.</p>
              <form action={generateDues}>
                <input type="hidden" name="month" value={month + "-01"} />
                <button type="submit" className="btn btn--teal" style={{ marginTop: 'var(--space-4)' }}>
                  Generate dues for {formatMonth(month)}
                </button>
              </form>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {rows.map((r) => {
                const badgeConfig = STATUS_BADGE[r.status] || { label: r.status, className: "badge--neutral" };

                return (
                  <div className="card" key={r.id || r.s.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-4)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                          <span style={{ fontWeight: 600, fontSize: '1rem' }}>{r.s?.name}</span>
                          {r.s?.classes?.name && <span className="badge badge--neutral">{r.s.classes.name}</span>}
                        </div>

                        <div className="text-muted" style={{ fontSize: '0.875rem' }}>
                          Due {rupee(r.amount || 0)} · Paid {rupee(r.paid || 0)}
                          {r.balance > 0 && <span style={{ marginLeft: 'var(--space-2)', color: 'var(--danger)', fontWeight: 500 }}> · Balance {rupee(r.balance)}</span>}
                        </div>
                      </div>

                      <span className={`badge ${badgeConfig.className}`} style={{ flexShrink: 0 }}>{badgeConfig.label}</span>
                    </div>

                    <form action={addPayment.bind(null, r.s?.id, month)}>
                      <input type="hidden" name="advance_amount" value="0" />

                      <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-3)' }}>
                        <div className="form-group" style={{ flex: 1, minWidth: 120, marginBottom: 0 }}>
                          <label htmlFor={`amt_${r.s?.id}`} className="form-label">Amount (₹)</label>
                          <input type="number" id={`amt_${r.s?.id}`} name="amount" min="1" step="any" defaultValue={r.balance || ""} required className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                        </div>

                        <div className="form-group" style={{ minWidth: 140, marginBottom: 0 }}>
                          <label htmlFor={`paid_${r.s?.id}`} className="form-label">Date paid</label>
                          <input type="date" id={`paid_${r.s?.id}`} name="paid_on" defaultValue={todayIST()} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                        </div>

                        <div className="form-group" style={{ minWidth: 120, marginBottom: 0 }}>
                          <label htmlFor={`method_${r.s?.id}`} className="form-label">Method</label>
                          <select id={`method_${r.s?.id}`} name="method" className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
                            <option value="cash">Cash</option>
                            <option value="upi">UPI</option>
                            <option value="other">Other</option>
                          </select>
                        </div>
                      </div>

                      <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
                        <label htmlFor={`note_${r.s?.id}`} className="form-label">Note (optional)</label>
                        <input type="text" id={`note_${r.s?.id}`} name="note" className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} placeholder="e.g. Partial payment, will pay rest next week" />
                      </div>

                      <button type="submit" className="btn btn--primary" style={{ maxWidth: 160 }}>
                        Save payment
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PAYMENTS TAB */}
      {tab === "payments" && (
        <div id="panel-payments" role="tabpanel" aria-labelledby="tab-payments">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Payments this month</h2>
            </div>

            {(payments || []).length === 0 ? (
              <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
                <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
                  <line x1="1" y1="10" x2="23" y2="10"/>
                </svg>
                <h3 className="empty-state__title">No payments recorded</h3>
                <p className="empty-state__message">Record payments from the Dues Ledger tab.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {(payments || []).map((p) => {
                  const student = (students || []).find((s) => s.id === p.student_id);
                  const adv = Number(p.advance_amount || 0);

                  return (
                    <div key={p.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, minWidth: 200 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-2)' }}>
                            <span style={{ fontWeight: 600, fontSize: '1rem' }}>{student?.name || "Unknown student"}</span>
                            {student?.classes?.name && <span className="badge badge--neutral">{student.classes.name}</span>}
                          </div>

                          <div className="text-muted" style={{ fontSize: '0.875rem', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
                            <span>{p.paid_on} · {rupee(p.amount)} · {p.method}</span>
                            {p.receipt_number && <span>{p.receipt_number}</span>}
                            {adv > 0 && <span style={{ color: 'var(--info)' }}>Advance {rupee(adv)}</span>}
                          </div>

                          {p.note && <div className="text-muted" style={{ fontSize: '0.8125rem', marginTop: 'var(--space-1)' }}>{p.note}</div>}
                        </div>

                        <form action={reversePayment.bind(null, p.id, month)}>
                          <button type="submit" className="btn btn--outline btn--sm" style={{ padding: 'var(--space-2) var(--space-3)', flexShrink: 0 }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 'var(--space-1)' }}>
                              <path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9"/>
                              <path d="M7 7V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v3"/>
                              <line x1="10" y1="12" x2="10" y2="17"/>
                              <line x1="14" y1="12" x2="14" y2="17"/>
                            </svg>
                            Reverse
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADVANCES TAB */}
      {tab === "advances" && (
        <div id="panel-advances" role="tabpanel" aria-labelledby="tab-advances">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Advances carried forward</h2>
            </div>

            {((dues || []).filter((d) => d.status === "advance")).length === 0 ? (
              <div className="empty-state" style={{ padding: 'var(--space-10) var(--space-6)' }}>
                <svg className="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <polyline points="16 12 12 8 8 12"/>
                  <line x1="12" y1="16" x2="12" y2="8"/>
                </svg>
                <h3 className="empty-state__title">No advances</h3>
                <p className="empty-state__message">Advances appear when payments exceed the current month's dues.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {(dues || []).filter((d) => d.status === "advance").map((d) => {
                  const student = (students || []).find((s) => s.id === d.student_id);

                  return (
                    <div key={d.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                          <span style={{ fontWeight: 600 }}>{student?.name || "Unknown"}</span>
                          {student?.classes?.name && <span className="badge badge--neutral">{student.classes.name}</span>}
                        </div>

                        <div className="text-muted" style={{ fontSize: '0.875rem' }}>Advance of {rupee(d.amount)} for {formatMonth(d.due_month.slice(0,7))}</div>
                      </div>

                      <span className="badge badge--info">Advance</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === "config" && (
        <div id="panel-config" role="tabpanel" aria-labelledby="tab-config">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Fee Settings</h2>
            </div>

            <form action={updateFeeConfig}>
              <div className="form-row" style={{ marginBottom: 'var(--space-4)', gap: 'var(--space-4)' }}>
                <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
                  <label htmlFor="due_day" className="form-label">Due day of month</label>
                  <input type="number" id="due_day" name="due_day" min="1" max="28" defaultValue={config?.due_day || 1} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>

                <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
                  <label htmlFor="receipt_prefix" className="form-label">Receipt prefix</label>
                  <input type="text" id="receipt_prefix" name="receipt_prefix" defaultValue={config?.receipt_prefix || "RCPT"} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>

                <div className="form-group" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
                  <label htmlFor="receipt_next_number" className="form-label">Next receipt #</label>
                  <input type="number" id="receipt_next_number" name="receipt_next_number" defaultValue={config?.receipt_next_number || 1} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
                <label className="checkbox-label">
                  <input type="checkbox" name="advance_allowed" defaultChecked={config?.advance_allowed} className="form-checkbox" />
                  <span>Allow advance payments (payments exceeding current dues)</span>
                </label>
              </div>

              <button type="submit" className="btn btn--primary">Save settings</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { FEE_LABEL, FEE_COLOR, rupee } from "@/lib/fees";
import { addPayment, deletePayment, generateDues, allocatePayment, reversePayment, printReceipt } from "./actions";

export default async function Fees({ searchParams }) {
  const supabase = createClient();
  const month = /^\d{4}-\d{2}$/.test(searchParams?.month || "") ? searchParams.month : todayIST().slice(0, 7);
  const tab = searchParams?.tab || "dues";
  const onlyDue = searchParams?.due === "1";

  const [{ data: students }, { data: payments }, { data: dues }, { data: config }] = await Promise.all([
    supabase.from("students").select("id,name,monthly_fee,joining_date,classes(name)").eq("active", true).order("name"),
    supabase.from("fee_payments").select("*").eq("fee_month", month + "-01").order("paid_on"),
    supabase.from("monthly_dues").select("*").eq("due_month", month + "-01").order("status"),
    supabase.from("fee_config").select("*").single(),
  ]);

  const all = (students || []).map((s) => {
    const d = (dues || []).find((d) => d.student_id === s.id) || { amount: 0, status: "not_due" };
    const paid = (payments || []).filter((p) => p.student_id === s.id).reduce((a, p) => a + Number(p.amount), 0);
    return { s, ...d, paid, balance: Math.max(0, Number(d.amount) - paid) };
  });
  const billed = all.filter((r) => ["paid", "partial", "unpaid", "overdue", "advance"].includes(r.status));
  const due = billed.reduce((a, r) => a + Number(r.amount || 0), 0);
  const collected = billed.reduce((a, r) => a + Math.min(Number(r.paid || 0), Number(r.amount || 0)), 0);
  const pending = billed.filter((r) => r.status !== "paid").length;
  const rows = all.filter((r) => r.status !== "not_due").filter((r) => !onlyDue || ["unpaid", "partial", "overdue", "advance"].includes(r.status));

  return (
    <>
      <h1>Fees & Dues Ledger</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Saved.</div>}

      <form method="get" className="card row" style={{ marginBottom: 14 }}>
        <div><label>Month</label><input type="month" name="month" defaultValue={month} /></div>
        <div><label>View</label>
          <select name="tab" defaultValue={tab}>
            <option value="dues">Dues Ledger</option>
            <option value="payments">Payments</option>
            <option value="advances">Advances</option>
            <option value="config">Settings</option>
          </select>
        </div>
        <div><label>Show</label><select name="due" defaultValue={onlyDue ? "1" : ""}><option value="">Everyone</option><option value="1">Only unpaid / part paid</option></select></div>
        <div style={{ alignSelf: "end" }}><button className="btn sec" type="submit">Apply</button></div>
      </form>

      <form action={generateDues} style={{ marginBottom: 14 }}>
        <input type="hidden" name="month" value={month + "-01"} />
        <button className="btn" type="submit">Generate dues for {month}</button>
        <span className="muted" style={{ marginLeft: 10 }}>Creates fee records for all active students for this month (safe to re-run).</span>
      </form>

      <div className="grid" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{rupee(Number(due) || 0)}</b><span>Total Dues</span></div>
        <div className="card stat"><b>{rupee(Number(collected) || 0)}</b><span>Collected</span></div>
        <div className="card stat"><b>{rupee(Math.max(0, Number(due) - Number(collected)))}</b><span>Outstanding</span></div>
        <div className="card stat"><b>{pending}</b><span>Students Pending</span></div>
      </div>

      {tab === "dues" && (
        <>
          {rows.length === 0 && <div className="card"><p className="muted">No dues this month. Generate dues first.</p></div>}
          {rows.map((r) => (
            <div className="card" key={r.id || r.s.id}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span><b>{r.s?.name}</b> <span className="muted">{r.s?.classes?.name || ""}</span><br />
                  <span className="muted">Due {rupee(r.amount || 0)} · Paid {rupee(r.paid || 0)}{r.balance > 0 ? ` · Balance ${rupee(r.balance)}` : ""}</span></span>
                <span className="tag" style={{ background: "#0000", border: `1px solid ${FEE_COLOR[r.status]}`, color: FEE_COLOR[r.status], alignSelf: "start" }}>{FEE_LABEL[r.status]}</span>
              </div>
              <form action={addPayment.bind(null, r.s?.id, todayIST().slice(0,7))} style={{ marginTop: 8 }}>
                <input type="hidden" name="advance_amount" value="0" />
                <div className="row">
                  <div><label>Amount (₹)</label><input name="amount" type="number" min="1" step="any" defaultValue={r.balance || ""} required /></div>
                  <div><label>Date paid</label><input name="paid_on" type="date" defaultValue={todayIST()} /></div>
                  <div><label>Method</label><select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="other">Other</option></select></div>
                </div>
                <label>Note (optional)</label><input name="note" />
                <div style={{ marginTop: 10 }}><button className="btn">Save payment</button></div>
              </form>
            </div>
          ))}
        </>
      )}

      {tab === "payments" && (
        <div className="card">
          <h2>Payments this month</h2>
          {(payments || []).length === 0 && <p className="muted">No payments recorded for {month}. Add them from the Dues Ledger tab.</p>}
          {(payments || []).map((p) => {
            const student = (students || []).find((s) => s.id === p.student_id);
            const adv = Number(p.advance_amount || 0);
            return (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
                <span>
                  <b>{student?.name || "Unknown student"}</b>
                  <br />
                  <span className="muted">
                    {p.paid_on} · {rupee(p.amount)} · {p.method}
                    {p.receipt_number ? ` · ${p.receipt_number}` : ""}
                    {adv > 0 ? ` · Advance ${rupee(adv)}` : ""}
                  </span>
                  {p.note ? <br /> : null}
                  {p.note ? <span className="muted">{p.note}</span> : null}
                </span>
                <form action={reversePayment.bind(null, p.id, month)} style={{ flexShrink: 0 }}>
                  <button className="btn sec" style={{ padding: "6px 12px" }}>↩ Reverse</button>
                </form>
              </div>
            );
          })}
        </div>
      )}

      {tab === "config" && (
        <div className="card">
          <h2>Fee Settings</h2>
          <form action={updateFeeConfig} style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div><label>Due day of month</label><input name="due_day" type="number" min="1" max="28" defaultValue={config?.due_day || 1} /></div>
            <div><label>Receipt prefix</label><input name="receipt_prefix" defaultValue={config?.receipt_prefix || "RCPT"} /></div>
            <div><label>Next receipt #</label><input name="receipt_next_number" type="number" defaultValue={config?.receipt_next_number || 1} /></div>
            <div><label><input type="checkbox" name="advance_allowed" defaultChecked={config?.advance_allowed} /> Allow advance payments</label></div>
            <div style={{ marginTop: 12 }}><button className="btn">Save settings</button></div>
          </form>
        </div>
      )}
    </>
  );
}

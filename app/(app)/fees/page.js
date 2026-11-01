import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { monthStatus, FEE_LABEL, FEE_COLOR, rupee } from "@/lib/fees";
import { addPayment, deletePayment } from "./actions";

export default async function Fees({ searchParams }) {
  const supabase = createClient();
  const month = /^\d{4}-\d{2}$/.test(searchParams?.month || "") ? searchParams.month : todayIST().slice(0, 7);
  const onlyDue = searchParams?.due === "1";
  const [{ data: students }, { data: payments }] = await Promise.all([
    supabase.from("students").select("id,name,monthly_fee,joining_date,classes(name)").eq("active", true).order("name"),
    supabase.from("fee_payments").select("*").eq("fee_month", month + "-01").order("paid_on"),
  ]);
  const all = (students || []).map((s) => ({ s, ...monthStatus(s, payments || [], month), pays: (payments || []).filter((p) => p.student_id === s.id) }));
  const billed = all.filter((r) => ["paid", "partial", "unpaid"].includes(r.status));
  const due = billed.reduce((a, r) => a + r.fee, 0);
  const collected = billed.reduce((a, r) => a + Math.min(r.paid, r.fee), 0);
  const pending = billed.filter((r) => r.status !== "paid").length;
  const rows = all.filter((r) => r.status !== "not_started").filter((r) => !onlyDue || ["unpaid", "partial"].includes(r.status));
  return (
    <>
      <h1>Fees</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <form className="card row" method="get">
        <div><label>Month</label><input type="month" name="month" defaultValue={month} /></div>
        <div><label>Show</label><select name="due" defaultValue={onlyDue ? "1" : ""}><option value="">Everyone</option><option value="1">Only unpaid / part paid</option></select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Show</button></div>
      </form>
      <div className="grid" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{rupee(due)}</b><span>Total fees due</span></div>
        <div className="card stat"><b>{rupee(collected)}</b><span>Collected</span></div>
        <div className="card stat"><b>{rupee(Math.max(0, due - collected))}</b><span>Balance</span></div>
        <div className="card stat"><b>{pending}</b><span>Students pending</span></div>
      </div>
      {rows.length === 0 && <div className="card"><p className="muted">No students to show. Set each student's monthly fee on their Edit page.</p></div>}
      {rows.map((r) => (
        <div className="card" key={r.s.id}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <span><b>{r.s.name}</b> <span className="muted">{r.s.classes?.name}</span><br />
              <span className="muted">Fee {rupee(r.fee)} · Paid {rupee(r.paid)}{r.balance > 0 ? ` · Balance ${rupee(r.balance)}` : ""}</span></span>
            <span className="tag" style={{ background: "#0000", border: `1px solid ${FEE_COLOR[r.status]}`, color: FEE_COLOR[r.status], alignSelf: "start" }}>{FEE_LABEL[r.status]}</span>
          </div>
          {r.pays.map((p) => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid var(--line)", marginTop: 6 }}>
              <span className="muted">{p.paid_on} · {rupee(p.amount)} · {p.method}{p.note ? ` · ${p.note}` : ""}</span>
              <form action={deletePayment.bind(null, p.id, month)}><button className="btn sec" style={{ padding: "2px 10px" }}>✕</button></form>
            </div>
          ))}
          <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: "pointer", color: "var(--brand)" }}>+ Add payment</summary>
            <form action={addPayment.bind(null, r.s.id, month)}>
              <div className="row">
                <div><label>Amount (₹)</label><input name="amount" type="number" min="1" step="any" defaultValue={r.balance || ""} required /></div>
                <div><label>Date paid</label><input name="paid_on" type="date" defaultValue={todayIST()} /></div>
                <div><label>Method</label><select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="other">Other</option></select></div>
              </div>
              <label>Note (optional)</label><input name="note" />
              <div style={{ marginTop: 10 }}><button className="btn">Save payment</button></div>
            </form>
          </details>
        </div>
      ))}
    </>
  );
}

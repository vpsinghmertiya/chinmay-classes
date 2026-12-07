import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { rupee, FEE_LABEL } from "@/lib/fees";
import PrintButton from "@/components/PrintButton";
import Link from "next/link";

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
      <p className="noprint"><Link href="/reports">← Reports</Link></p>

      <form method="get" className="card row noprint" style={{ marginBottom: 14 }}>
        <div><label>Month</label><input type="month" name="month" defaultValue={month} /></div>
        <div style={{ alignSelf: "end" }}><button className="btn sec" type="submit">Apply</button></div>
      </form>

      <div className="card">
        <p style={{ textAlign: "center", margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: ".08em" }}>CHINMAY CLASSES</p>
        <p style={{ textAlign: "center", margin: "2px 0 10px" }}>Class Fee Summary — {month}</p>
        <p style={{ textAlign: "center", margin: 0 }} className="muted">Generated {todayIST()} · Total due {rupee(totalDue)} · Collected {rupee(totalCollected)}</p>
      </div>

      {groups.length === 0 && <div className="card"><p className="muted">No dues generated for {month} yet. Generate them from the Fees page first.</p></div>}

      {groups.map((g) => (
        <div className="card" key={g.c.id}>
          <h2>{g.c.name}</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--line)", textAlign: "left" }}>
                <th style={{ padding: "6px 4px" }}>Student</th>
                <th style={{ padding: "6px 4px", textAlign: "right" }}>Due</th>
                <th style={{ padding: "6px 4px", textAlign: "right" }}>Paid</th>
                <th style={{ padding: "6px 4px", textAlign: "right" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r.s.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "6px 4px" }}>{r.s.name}</td>
                  <td style={{ padding: "6px 4px", textAlign: "right" }}>{rupee(r.amount)}</td>
                  <td style={{ padding: "6px 4px", textAlign: "right" }}>{rupee(r.paid)}</td>
                  <td style={{ padding: "6px 4px", textAlign: "right" }}>{FEE_LABEL[r.status] || r.status}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700 }}>
                <td style={{ padding: "6px 4px" }}>Total</td>
                <td style={{ padding: "6px 4px", textAlign: "right" }}>{rupee(g.due)}</td>
                <td style={{ padding: "6px 4px", textAlign: "right" }}>{rupee(g.collected)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}

      <div className="card noprint">
        <PrintButton />
      </div>
    </>
  );
}

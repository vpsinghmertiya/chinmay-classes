import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { nextMonthStart } from "@/lib/fees";
import { addExpense, deleteExpense } from "./actions";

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
      <h1>Expenses</h1>
      <form method="get" className="card row" style={{ marginBottom: 14 }}>
        <div><label>Month</label><input type="month" name="month" defaultValue={month} /></div>
        <div style={{ alignSelf: "end" }}><button className="btn sec" type="submit">Apply</button></div>
      </form>

      <div className="grid" style={{ marginBottom: 14 }}>
        {(Object.keys(catStats) || []).map(cat => (
          <div className="card stat" key={cat}><b>₹{catStats[cat].toLocaleString("en-IN")}</b><span>{cat}</span></div>
        ))}
      </div>

      <form className="card" action={addExpense}>
        <h2>Add Expense</h2>
        <div className="row">
          <div><label>Category</label>
            <select name="category" required>
              <option value="">New category...</option>
              {["Rent", "Electricity", "Stationery", "Salaries", "Transport", "Maintenance", "Other"].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select></div>
          <div><label>Amount (₹)</label><input name="amount" type="number" min="1" step="any" required /></div>
          <div><label>Date</label><input type="date" name="expense_date" defaultValue={todayIST()} /></div>
        </div>
        <div className="row">
          <div><label>Method</label><select name="payment_method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank Transfer</option><option value="other">Other</option></select></div>
          <div><label>Description</label><input name="description" /></div>
        </div>
        <div style={{ marginTop: 12 }}><button className="btn">Add expense</button></div>
      </form>

      <div className="card">
        <h2>Expenses ({month})</h2>
        {(expenses || []).length === 0 && <p className="muted">No expenses this month.</p>}
        {(expenses || []).map((e) => (
          <div key={e.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span><b>{e.category}</b> · {e.description || ""}<br /><span className="muted">{e.expense_date} · ₹{e.amount} · {e.payment_method}</span></span>
            <form action={deleteExpense.bind(null, e.id)}><button className="btn sec" style={{ padding: "2px 10px" }}>✕</button></form>
          </div>
        ))}
      </div>
    </>
  );
}

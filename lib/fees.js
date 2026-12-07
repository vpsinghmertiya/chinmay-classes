export const ym = (d) => String(d).slice(0, 7);

// student: {id, monthly_fee, joining_date}; payments: [{student_id, fee_month, amount}]; month: "YYYY-MM"
export function monthStatus(student, payments, month) {
  const fee = Number(student.monthly_fee || 0);
  const paid = payments
    .filter((p) => p.student_id === student.id && ym(p.fee_month) === month)
    .reduce((a, p) => a + Number(p.amount), 0);
  if (ym(student.joining_date) > month) return { fee, paid, balance: 0, status: "not_started" };
  if (fee <= 0) return { fee, paid, balance: 0, status: "no_fee" };
  return { fee, paid, balance: Math.max(0, fee - paid), status: paid >= fee ? "paid" : paid > 0 ? "partial" : "unpaid" };
}
export function nextMonthStart(m) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
}
export function lastMonths(current, n) {
  let [y, m] = current.split("-").map(Number);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1; if (m === 0) { m = 12; y -= 1; }
  }
  return out;
}
export const FEE_LABEL = { paid: "Paid", partial: "Part paid", unpaid: "Unpaid", no_fee: "Fee not set", not_started: "—", overdue: "Overdue", advance: "Advance", not_due: "—" };
export const FEE_COLOR = { paid: "#12805c", partial: "#b54708", unpaid: "#b42318", no_fee: "#667085", not_started: "#667085", overdue: "#b42318", advance: "#175cd3", not_due: "#667085" };
export const rupee = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const monthName = (m) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

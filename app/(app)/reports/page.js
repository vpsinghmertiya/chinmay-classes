import { createClient } from "@/lib/supabase/server";
import { exportStudents, exportFees, exportExpenses, exportAll } from "./actions";
import Link from "next/link";

export default async function Reports({ searchParams }) {
  const supabase = createClient();
  const [{ data: students }, { data: dues }] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("monthly_dues").select("id", { count: "exact", head: true }),
  ]);

  return (
    <>
      <h1>Reports & Exports</h1>

      <div className="grid" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{students?.count ?? 0}</b><span>Active students</span></div>
        <div className="card stat"><b>{dues?.count ?? 0}</b><span>Fee records</span></div>
      </div>

      <div className="card">
        <h2>Academic Reports</h2>
        <p className="muted">Per-student academic progress with charts and recommendations</p>
        <Link className="btn" href="/reports/academic">View Academic Reports</Link>
      </div>

      <div className="card">
        <h2>Data Exports</h2>
        <p className="muted">Download data for backup or external analysis</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
          <form action={exportStudents} style={{ display: "inline" }}>
            <input type="hidden" name="format" value="csv" />
            <button className="btn sec" type="submit">Export Students (CSV)</button>
          </form>
          <form action={exportStudents} style={{ display: "inline" }}>
            <input type="hidden" name="format" value="json" />
            <button className="btn sec" type="submit">Export Students (JSON)</button>
          </form>
          <form action={exportFees} style={{ display: "inline" }}>
            <input type="hidden" name="format" value="csv" />
            <button className="btn sec" type="submit">Export Fees (CSV)</button>
          </form>
          <form action={exportExpenses} style={{ display: "inline" }}>
            <button className="btn sec" type="submit">Export Expenses (CSV)</button>
          </form>
          <form action={exportAll} style={{ display: "inline" }}>
            <button className="btn" type="submit">Full Backup (JSON)</button>
          </form>
        </div>
      </div>

      <div className="card">
        <h2>Printable Reports</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <Link className="btn sec" href="/reports/academic">Student Academic Reports (PDF)</Link>
          <Link className="btn sec" href="/reports/fees">Student Fee Reports (PDF)</Link>
          <Link className="btn sec" href="/reports/class-summary">Class Fee Summary (PDF)</Link>
        </div>
      </div>
    </>
  );
}

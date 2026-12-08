import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST, isSundayIST } from "@/lib/dates";
import { monthStatus } from "@/lib/fees";

export default async function Dashboard({ searchParams }) {
  const supabase = createClient();
  const today = todayIST();
  const q = (searchParams?.q || "").trim();
  const [{ data: students }, { data: classes }, ws, rev, ready, pend, absent, fs, fp] = await Promise.all([
    supabase.from("students").select("id,name,class_id,schools(name)").eq("active", true).order("name"),
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("worksheets").select("id", { count: "exact", head: true }).eq("worksheet_date", today).neq("status", "draft"),
    supabase.from("student_topic_progress").select("student_id").in("status", ["needs_practice", "not_learned"]),
    supabase.from("student_topic_progress").select("student_id").eq("status", "learned"),
    supabase.from("daily_learning_records").select("id", { count: "exact", head: true }).in("status", ["assigned", "completed"]),
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("attendance_date", today).eq("status", "absent"),
    supabase.from("students").select("id,monthly_fee,joining_date").eq("active", true),
    supabase.from("fee_payments").select("student_id,amount,fee_month").eq("fee_month", today.slice(0, 7) + "-01"),
  ]);
  const all = students || [];
  const shown = q ? all.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())) : all;
  const uniq = (r) => new Set((r.data || []).map((x) => x.student_id)).size;
  const byClass = (classes || []).map((c) => ({ ...c, list: shown.filter((s) => s.class_id === c.id) })).filter((c) => c.list.length);
  const isSunday = isSundayIST();
  const feesPending = (fs.data || []).filter((st) => ["unpaid", "partial"].includes(monthStatus(st, fp.data || [], today.slice(0, 7)).status)).length;
  return (
    <>
      <h1>Dashboard</h1>
      <div className="grid" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{all.length}</b><span>Total students</span></div>
        <div className="card stat"><b>{ws.count ?? 0}</b><span>Worksheets today</span></div>
        <div className="card stat"><b>{uniq(rev)}</b><span>Need revision</span></div>
        <div className="card stat"><b>{uniq(ready)}</b><span>Have mastered topics</span></div>
        <div className="card stat"><b>{pend.count ?? 0}</b><span>Pending work</span></div>
        <Link className="card stat" href="/tests"><b>{isSunday ? "Test day" : "—"}</b><span>Weekly test</span></Link>
        <div className="card stat"><b>{absent.count ?? 0}</b><span>Absent today</span></div>
        <div className="card stat"><b>{feesPending}</b><span>Fees pending this month</span></div>
      </div>
      <form className="card row" method="get">
        <div><label>Quick student search</label><input name="q" defaultValue={q} placeholder="Type a name" /></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Search</button></div>
        <div><Link className="btn" href="/students" style={{ display: "block", textAlign: "center" }}>Generate today's classwork</Link></div>
      </form>
      {all.length === 0 && <div className="card"><p>No students yet. <Link href="/students/new">Add your first student</Link>.</p></div>}
      {byClass.map((c) => (
        <div className="card list" key={c.id}>
          <h2>{c.name} ({c.list.length})</h2>
          {c.list.map((s) => (
            <Link className="item" key={s.id} href={`/students/${s.id}`}><span>{s.name}</span><span className="muted">{s.schools?.name || ""}</span></Link>
          ))}
        </div>
      ))}
    </>
  );
}

import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { saveAttendance } from "./actions";
import SubmitButton from "@/components/SubmitButton";

export default async function Attendance({ searchParams }) {
  const supabase = createClient();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams?.date || "") ? searchParams.date : todayIST();
  const cls = searchParams?.class ?? "";
  let q = supabase.from("students").select("id,name,class_id,classes(name)").eq("active", true).order("name");
  if (cls !== "") q = q.eq("class_id", Number(cls));
  const [{ data: classes }, { data: students }, { data: att }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    q,
    supabase.from("attendance").select("student_id,status").eq("attendance_date", date),
  ]);
  const existing = Object.fromEntries((att || []).map((a) => [a.student_id, a.status]));
  const marked = (students || []).filter((s) => existing[s.id]).length;
  return (
    <>
      <h1>Attendance</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Attendance saved.</div>}
      <form className="card row" method="get">
        <div><label>Date</label><input type="date" name="date" defaultValue={date} /></div>
        <div><label>Class</label><select name="class" defaultValue={cls}>
          <option value="">All</option>{(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Show</button></div>
      </form>
      {(students || []).length === 0 ? <div className="card"><p>No students found.</p></div> : (
        <form className="card" action={saveAttendance.bind(null, date)}>
          <p className="muted">{marked} of {(students || []).length} already marked for {date}. Unmarked students are pre-set to Present: change the absentees, then save.</p>
          {students.map((s) => (
            <div key={s.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <b>{s.name}</b> <span className="muted">{s.classes?.name}</span>
              <div className="checks" style={{ display: "flex", gap: 18, marginTop: 4 }}>
                {[["present", "Present"], ["absent", "Absent"], ["late", "Late"]].map(([v, l]) => (
                  <label key={v}><input type="radio" name={`s_${s.id}`} value={v} defaultChecked={(existing[s.id] || "present") === v} /> {l}</label>
                ))}
              </div>
            </div>
          ))}
          <div style={{ marginTop: 14 }}><SubmitButton pendingText="Saving…">Save attendance</SubmitButton></div>
        </form>
      )}
    </>
  );
}

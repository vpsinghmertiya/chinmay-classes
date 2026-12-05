import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { generateWeeklyTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";

export default async function Tests({ searchParams }) {
  const supabase = createClient();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams?.date || "") ? searchParams.date : todayIST();
  const [{ data: students }, { data: tests }] = await Promise.all([
    supabase.from("students").select("id,name,class_id,classes(name)").eq("active", true).order("name"),
    supabase.from("weekly_tests").select("*, students(name, classes(name))").order("week_end", { ascending: false }).limit(30),
  ]);
  const since = daysAgoIST(6);
  return (
    <>
      <h1>Weekly tests</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <div className="card">
        <h2>Generate a test</h2>
        <p className="muted">Reuses approved questions from the week's worksheets (last 7 days of topics). Sunday is test day by tradition, but you can generate any day.</p>
        <form action={generateWeeklyTest}>
          <div className="row">
            <div><label>Student</label>
              <select name="student_id" required defaultValue="">
                <option value="" disabled>Select student</option>
                {(students || []).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.classes?.name}</option>)}
              </select></div>
            <div><label>Date (week containing this date)</label><input type="date" name="date" defaultValue={date} /></div>
            <div><label>Questions</label><input type="number" name="count" min="5" max="20" defaultValue={10} /></div>
          </div>
          <div style={{ marginTop: 12 }}><SubmitButton pendingText="Generating test…">Generate test</SubmitButton></div>
        </form>
      </div>
      <div className="card">
        <h2>Recent tests</h2>
        {(tests || []).length === 0 && <p className="muted">No tests yet.</p>}
        {(tests || []).map((t) => (
          <div key={t.id} className="item" style={{ display: "flex", justifyContent: "space-between", padding: "10px 4px", borderBottom: "1px solid var(--line)" }}>
            <Link href={`/tests/${t.id}/mark`}>
              <b>{t.students?.name}</b> <span className="muted">{t.students?.classes?.name}</span><br />
              <span className="muted">Week {t.week_start} → {t.week_end} · {t.status === "marked" ? "Marked" : "Needs marking"}</span>
            </Link>
            <span className="tag" style={t.status === "marked" ? { background: "#ecfdf3", color: "#12805c" } : { background: "#fffaeb", color: "#b54708" }}>
              {t.status === "marked" ? "Marked" : "Open"}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

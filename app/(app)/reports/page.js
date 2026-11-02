import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { breakdown } from "@/lib/report";

export default async function Reports({ searchParams }) {
  const supabase = createClient();
  const cls = searchParams?.class ?? "";
  let q = supabase.from("students").select("id,name,class_id,classes(name),student_subjects(subjects(id,name))").eq("active", true).order("name");
  if (cls !== "") q = q.eq("class_id", Number(cls));
  const [{ data: classes }, { data: students }, { data: topics }, { data: prog }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    q,
    supabase.from("topics").select("id,class_id,subject_id"),
    supabase.from("student_topic_progress").select("student_id,topic_id,status"),
  ]);
  const byStudent = {};
  (prog || []).forEach((p) => { (byStudent[p.student_id] ||= {})[p.topic_id] = p; });
  return (
    <>
      <h1>Progress overview</h1>
      <form className="card row" method="get">
        <div><label>Class</label><select name="class" defaultValue={cls}><option value="">All</option>{(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Filter</button></div>
      </form>
      {(students || []).length === 0 && <div className="card"><p className="muted">No students found.</p></div>}
      {(students || []).map((s) => (
        <div className="card" key={s.id}>
          <Link href={`/students/${s.id}/report`}><b>{s.name}</b></Link> <span className="muted">{s.classes?.name}</span>
          {(s.student_subjects || []).map((x) => x.subjects).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map((sub) => {
            const t = (topics || []).filter((x) => x.class_id === s.class_id && x.subject_id === sub.id);
            const b = breakdown(t, byStudent[s.id] || {});
            const pct = b.total ? Math.round((100 * b.learned) / b.total) : 0;
            return (
              <div key={sub.id} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                <span style={{ width: 110, fontSize: 14 }}>{sub.name}</span>
                <div style={{ flex: 1, height: 10, background: "#eef0f3", borderRadius: 5, overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: "#12805c" }} /></div>
                <span className="muted" style={{ width: 80, textAlign: "right" }}>{b.learned}/{b.total}</span>
                {b.needs_practice + b.not_learned > 0 && <span className="tag" style={{ background: "#fffaeb", color: "#b54708" }}>{b.needs_practice + b.not_learned} revise</span>}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

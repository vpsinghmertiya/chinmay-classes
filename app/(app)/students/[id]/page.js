import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteStudent } from "../actions";
import { addObservation } from "./learning-actions";
import SubjectCard from "@/components/SubjectCard";
import { todayIST, daysAgoIST } from "@/lib/dates";

export default async function StudentProfile({ params, searchParams }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("students").select("*, classes(name), schools(name)").eq("id", params.id).maybeSingle();
  if (!s) notFound();
  const { data: ss } = await supabase.from("student_subjects").select("subjects(id,name)").eq("student_id", params.id);
  const subjects = (ss || []).map((x) => x.subjects).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  const ids = subjects.map((x) => x.id);
  const [{ data: topics }, { data: records }, { data: prog }, { data: obs }, { data: wsheets }] = await Promise.all([
    ids.length ? supabase.from("topics").select("id,subject_id,name,sequence").eq("class_id", s.class_id).in("subject_id", ids).order("sequence") : { data: [] },
    supabase.from("daily_learning_records").select("*").eq("student_id", params.id).order("record_date", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("student_topic_progress").select("topic_id,status").eq("student_id", params.id),
    supabase.from("teacher_observations").select("*, subjects(name)").eq("student_id", params.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("worksheets").select("id,subject_id,title,worksheet_date").eq("student_id", params.id).neq("status", "draft").order("created_at", { ascending: false }).limit(50),
  ]);
  const progress = Object.fromEntries((prog || []).map((p) => [p.topic_id, p]));
  const today = { today: todayIST(), sixAgo: daysAgoIST(5) };
  return (
    <>
      <div className="card">
        <h1>{s.name}</h1>
        {searchParams?.error && <div className="err">{searchParams.error}</div>}
        {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Saved.</div>}
        <p><span className="tag">{s.classes?.name}</span><span className="tag">{s.learning_level}</span></p>
        <p className="muted">School: {s.schools?.name || "—"} · Joined: {s.joining_date}</p>
        {s.notes && <p className="muted">Notes: {s.notes}</p>}
        <div className="row">
          <Link className="btn sec" href={`/students/${s.id}/edit`} style={{ textAlign: "center" }}>Edit</Link>
          <form action={deleteStudent.bind(null, s.id)}><button className="btn danger" style={{ width: "100%" }}>Delete student</button></form>
        </div>
      </div>

      {subjects.length === 0 && <div className="card"><p>No subjects selected. Tap Edit and tick subjects.</p></div>}
      {subjects.map((sub) => (
        <SubjectCard key={sub.id} studentId={s.id} subject={sub} today={today} progress={progress}
          topics={(topics || []).filter((t) => t.subject_id === sub.id)}
          records={(records || []).filter((r) => r.subject_id === sub.id)}
          lastWorksheet={(wsheets || []).find((w) => w.subject_id === sub.id)} />
      ))}

      <div className="card">
        <h2>Teacher's observations</h2>
        <form action={addObservation.bind(null, s.id)}>
          <select name="subject_id" defaultValue=""><option value="">General</option>{subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <label>Observation</label><textarea name="observation" rows={2} required />
          <div style={{ marginTop: 10 }}><button className="btn sec">Add observation</button></div>
        </form>
        {(obs || []).map((o) => (
          <p key={o.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
            <span className="muted">{o.created_at.slice(0, 10)} · {o.subjects?.name || "General"}</span><br />{o.observation}
          </p>
        ))}
      </div>
    </>
  );
}

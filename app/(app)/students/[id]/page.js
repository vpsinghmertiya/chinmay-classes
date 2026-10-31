import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteStudent } from "../actions";

export default async function StudentProfile({ params, searchParams }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("students").select("*, classes(name), schools(name)").eq("id", params.id).maybeSingle();
  if (!s) notFound();
  const { data: ss } = await supabase.from("student_subjects").select("subjects(name)").eq("student_id", params.id);
  return (
    <>
      <div className="card">
        <h1>{s.name}</h1>
        {searchParams?.error && <div className="err">{searchParams.error}</div>}
        <p><span className="tag">{s.classes?.name}</span><span className="tag">{s.learning_level}</span></p>
        <p className="muted">School: {s.schools?.name || "—"} · Joined: {s.joining_date}</p>
        <p>Subjects: {(ss || []).map((x) => x.subjects?.name).join(", ") || "—"}</p>
        {s.notes && <p className="muted">Notes: {s.notes}</p>}
        <div className="row">
          <Link className="btn sec" href={`/students/${s.id}/edit`}>Edit</Link>
          <form action={deleteStudent.bind(null, s.id)}>
            <button className="btn danger" style={{ width: "100%" }}>Delete student</button>
          </form>
        </div>
      </div>
      <div className="card"><h2>Learning history</h2>
        <p className="muted">Subject-wise history, topic progress and worksheets arrive in Phase 2–3.</p></div>
    </>
  );
}

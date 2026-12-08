import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Students({ searchParams }) {
  const supabase = createClient();
  const q = (searchParams?.q || "").trim();
  const cls = searchParams?.class || "";
  const school = searchParams?.school || "";
  const [{ data: classes }, { data: schools }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("schools").select("*").order("name"),
  ]);
  let query = supabase.from("students").select("id,name,class_id,learning_level,classes(name),schools(name)").eq("active", true).order("name");
  if (q) query = query.ilike("name", `%${q.replace(/[%,]/g, "")}%`);
  if (cls !== "") query = query.eq("class_id", Number(cls));
  if (school) query = query.eq("school_id", school);
  const { data: students, error } = await query;
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <h1 style={{ flex: 3 }}>Students</h1>
        <Link className="btn" href="/students/new" style={{ textAlign: "center" }}>+ Add student</Link>
      </div>
      <form className="card row" method="get">
        <div><label>Search name</label><input name="q" defaultValue={q} placeholder="Name" /></div>
        <div><label>Class</label><select name="class" defaultValue={cls}>
          <option value="">All</option>{(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label>School</label><select name="school" defaultValue={school}>
          <option value="">All</option>{(schools || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Filter</button></div>
      </form>
      {error && <div className="err">{error.message}</div>}
      <div className="card list">
        {(students || []).length === 0 && <p className="muted">No students found.</p>}
        {(students || []).map((s) => (
          <Link className="item" key={s.id} href={`/students/${s.id}`}>
            <span>{s.name}<br /><span className="muted">{s.schools?.name || "No school"}</span></span>
            <span><span className="tag">{s.classes?.name}</span></span>
          </Link>
        ))}
      </div>
    </>
  );
}

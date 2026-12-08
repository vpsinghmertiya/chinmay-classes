import { createClient } from "@/lib/supabase/server";
import { addTopic, deleteTopic } from "./actions";
import { addTopicsBulk } from "./actions-bulk";

export default async function Topics({ searchParams }) {
  const supabase = createClient();
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
  ]);
  const cls = searchParams?.class ?? "0";
  const sub = searchParams?.subject || subjects?.[0]?.id || "";
  const { data: topics } = sub
    ? await supabase.from("topics").select("*").eq("class_id", Number(cls)).eq("subject_id", sub).order("sequence")
    : { data: [] };
  const back = `/topics?class=${cls}&subject=${sub}`;
  return (
    <>
      <h1>Topics</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <form className="card row" method="get">
        <div><label>Class</label><select name="class" defaultValue={cls}>{(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label>Subject</label><select name="subject" defaultValue={sub}>{(subjects || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Show</button></div>
      </form>
      <div className="card">
        {(topics || []).length === 0 && <p className="muted">No topics yet for this class and subject.</p>}
        {(topics || []).map((t) => (
          <div key={t.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span>{t.sequence}. {t.name}<br /><span className="muted">{t.learning_objective || ""}</span></span>
            <form action={deleteTopic.bind(null, t.id, back)}><button className="btn sec" style={{ padding: "4px 10px" }}>✕</button></form>
          </div>
        ))}
      </div>
      <form className="card" action={addTopic}>
        <h2>Add topic (goes to the end of the order)</h2>
        <input type="hidden" name="class_id" value={cls} /><input type="hidden" name="subject_id" value={sub} />
        <label>Topic name</label><input name="name" required />
        <label>Chapter (optional)</label><input name="chapter" />
        <label>Learning objective (optional)</label><input name="objective" />
        <div style={{ marginTop: 12 }}><button className="btn">Add topic</button></div>
      </form>
      <form className="card" action={addTopicsBulk}>
        <h2>Add many topics at once</h2>
        <p className="muted">One topic per line, in teaching order. Use this to set up Classes 1–10.</p>
        <input type="hidden" name="class_id" value={cls} /><input type="hidden" name="subject_id" value={sub} />
        <textarea name="names" rows={6} placeholder={"Topic one\nTopic two\nTopic three"} />
        <div style={{ marginTop: 12 }}><button className="btn sec">Add all</button></div>
      </form>
    </>
  );
}

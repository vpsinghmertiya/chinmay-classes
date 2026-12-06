import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { recommend, STATUS_LABEL } from "@/lib/progression";
import { recordClassProgress } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import Link from "next/link";

export default async function ClassProgress({ searchParams, params }) {
  const supabase = createClient();
  const clsId = searchParams?.class || (params?.id ? Number(params.id) : "");
  let q = supabase.from("classes").select("id,name").order("sort_order");
  if (clsId && clsId !== "") q = q.eq("id", Number(clsId));
  const [{ data: classes }, { data: subjects }, { data: topics }] = await Promise.all([
    q,
    supabase.from("subjects").select("*").order("name"),
    supabase.from("topics").select("id,name,class_id,subject_id,sequence").order("sequence"),
  ]);
  const subjectId = searchParams?.subject || (subjects?.[0]?.id || "");
  const selectedTopics = topics
    ? topics.filter((t) => t.subject_id === subjectId && t.class_id === (clsId ? Number(clsId) : 2)).sort((a, b) => a.sequence - b.sequence)
    : [];
  const back = `/class-progress?class=${clsId || ""}&subject=${subjectId}`;
  return (
    <>
      <h1>Class Progress</h1>
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Progress recorded for {classes?.find(c => c.id === Number(clsId))?.name || ""} class students.</div>}
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <form className="card row" method="get">
        <div><label>Class</label>
          <select name="class" defaultValue={clsId || ""}>
            <option value="">All classes</option>
            {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div><label>Subject</label>
          <select name="subject" defaultValue={subjectId}>
            {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Show topics</button></div>
      </form>
      {selectedTopics.length > 0 && (
        <form className="card" action={recordClassProgress}>
          <input type="hidden" name="class_id" value={clsId || ""} />
          <input type="hidden" name="subject_id" value={subjectId} />
          <div className="row">
            <div><label>Date</label><input type="date" name="date" defaultValue={todayIST()} /></div>
            <div><label>Status</label>
              <select name="status" defaultValue="learned">
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
          </div>
          <label>Topic taught today</label>
          <select name="topic_id" required>
            <option value="">Select a topic</option>
            {selectedTopics.map((t) => (
              <option key={t.id} value={t.id}>{t.sequence}. {t.name}</option>
            ))}
          </select>
          <div style={{ marginTop: 12 }}><SubmitButton>Record for all students</SubmitButton></div>
        </form>
      )}
      {selectedTopics.length === 0 && clsId && subjectId && (
        <div className="card"><p className="muted">No topics found for {classes?.find(c => c.id === Number(clsId))?.name || "selected"} class and {subjects?.find(s => s.id === subjectId)?.name || "selected"} subject.</p></div>
      )}
      {!clsId && !subjectId && (
        <div className="card"><p className="muted">Select class and subject to record progress.</p></div>
      )}
      <div style={{ marginTop: 16 }}><Link className="btn" href="/">← Back to Dashboard</Link></div>
    </>
  );
}
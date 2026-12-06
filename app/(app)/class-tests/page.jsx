import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import Link from "next/link";
import { generateGroupTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import PdfSheet from "@/components/PdfSheet";

export default async function ClassTests({ searchParams }) {
  const supabase = createClient();
  const clsId = searchParams?.class || "";
  const subjectId = searchParams?.subject || "";
  // 1. Load all dropdowns
  const [{ data: classes }, { data: subjects }, { data: topics }] = await Promise.all([
    supabase.from("classes").select("id,name").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("topics").select("id,name,class_id,subject_id,sequence").order("name"),
  ]);
  // 2. Filter topics by subject (and optionally class)
  const activeSubjectId = subjectId || (subjects?.[0]?.id || "");
  const selectedTopics = (topics || [])
    .filter((t) => t.subject_id === activeSubjectId && (!clsId || t.class_id === Number(clsId)))
    .sort((a, b) => a.sequence - b.sequence);
  const back = `/class-tests?class=${clsId || ""}&subject=${activeSubjectId}`;
  return (
    <>
      <h1>Class Tests</h1>
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Test generated!</div>}
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <div className="card">
        <h2>Generate Group Test</h2>
        <p className="muted">One PDF for all students. AI pulls questions from approved bank or recent topics.</p>
        <form className="row" method="get">
          <div><label>Class</label>
            <select name="class" defaultValue={clsId || ""}>
              <option value="">All classes</option>
              {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label>Subject</label>
            <select name="subject" defaultValue={activeSubjectId}>
              {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><button className="btn sec">Load topics</button></div>
        </form>
        {selectedTopics.length > 0 && (
          <form action={generateGroupTest} style={{ marginTop: 16 }}>
            <input type="hidden" name="class_id" value={clsId || "0"} />
            <input type="hidden" name="subject_id" value={activeSubjectId} />
            <div className="row">
              <div><label>Date</label><input type="date" name="date" defaultValue={todayIST()} /></div>
              <div><label>Questions</label><input type="number" name="count" min="5" max="20" defaultValue="10" /></div>
            </div>
            <label>Topics (checked = include)</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {selectedTopics.map((t) => (
                <label key={t.id} style={{ display: "flex", alignItems: "center", gap: 4, background: "#f6f7fb", padding: "4px 8px", borderRadius: 6 }}>
                  <input type="checkbox" name="topic_ids" value={t.id} defaultChecked />
                  <span>{t.name}</span>
                </label>
              ))}
            </div>
            <div style={{ marginTop: 12 }}><SubmitButton>Generate PDF</SubmitButton></div>
          </form>
        )}
        {(clsId || activeSubjectId) && selectedTopics.length === 0 && (
          <p className="muted">No topics found for {classes?.find(c => c.id === Number(clsId))?.name || "selected"} class and {subjects?.find(s => s.id === activeSubjectId)?.name || "selected"} subject.</p>
        )}
        {!clsId && !activeSubjectId && <p className="muted">Select class and subject to generate test.</p>}
      </div>
      <div style={{ marginTop: 16 }}><Link className="btn" href="/">← Back to Dashboard</Link></div>
    </>
  );
}
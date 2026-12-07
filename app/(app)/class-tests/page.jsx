import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { generateGroupTest, createManualTest } from "./actions";
import SubmitButton from "@/components/SubmitButton";

export default async function ClassTests({ searchParams }) {
  const supabase = createClient();
  const clsId = searchParams?.class ?? "";
  const subjectId = searchParams?.subject || "";

  const [{ data: classes }, { data: subjects }, { data: tests }] = await Promise.all([
    supabase.from("classes").select("id,name").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("worksheets").select("id,title,worksheet_date,kind,subjects(name)").is("student_id", null).order("created_at", { ascending: false }).limit(20),
  ]);

  // Topics only shown after both class and subject are chosen (GET form reloads page)
  let topicRows = [];
  if (clsId !== "" && subjectId) {
    const { data: t } = await supabase.from("topics").select("id,name,sequence")
      .eq("class_id", Number(clsId)).eq("subject_id", subjectId).order("sequence");
    topicRows = t || [];
  }
  const clsName = (classes || []).find((c) => String(c.id) === String(clsId))?.name || "";
  const subName = (subjects || []).find((s) => s.id === subjectId)?.name || "";

  return (
    <>
      <h1>Class tests (one paper for the whole class)</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Test created.</div>}

      <form className="card row" method="get">
        <div><label>Class</label>
          <select name="class" defaultValue={clsId}>
            <option value="">Select class</option>
            {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div><label>Subject</label>
          <select name="subject" defaultValue={subjectId}>
            <option value="">Select subject</option>
            {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div><button className="btn sec" style={{ width: "100%" }}>Show topics</button></div>
      </form>

      {clsId !== "" && subjectId && topicRows.length === 0 && (
        <div className="card"><p className="muted">No topics for {clsName} · {subName}. Add them on the Topics page first.</p></div>
      )}

      {topicRows.length > 0 && (
        <>
          <form className="card" action={generateGroupTest}>
            <h2>AI-generated test: {clsName} · {subName}</h2>
            <p className="muted">Tick topics → AI reuses your approved questions; if none, it writes fresh ones.</p>
            <input type="hidden" name="class_id" value={clsId} />
            <input type="hidden" name="subject_id" value={subjectId} />
            <input type="hidden" name="mode" value="ai" />
            <div className="checks" style={{ margin: "8px 0" }}>
              {topicRows.map((t) => (
                <label key={t.id}><input type="checkbox" name="topic_ids" value={t.id} /> {t.sequence}. {t.name}</label>
              ))}
            </div>
            <div className="row">
              <div><label>Date</label><input type="date" name="date" defaultValue={todayIST()} /></div>
              <div><label>Questions</label><input type="number" name="count" min="5" max="20" defaultValue={10} /></div>
            </div>
            <div><label>Total marks (e.g., 15 questions = 50 marks)</label><input type="number" name="total_marks" min="1" max="200" defaultValue={10} /></div>
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Creating test… (AI may take up to a minute)">Generate with AI</SubmitButton></div>
          </form>

          <hr style={{ margin: "16px 0" }} />
          <form className="card" action={createManualTest}>
            <h2>Manual/blank test: {clsName} · {subName}</h2>
            <p className="muted">No AI — blank template. Fill questions by hand after printing. Useful for power cuts or offline tests.</p>
            <input type="hidden" name="class_id" value={clsId} />
            <input type="hidden" name="subject_id" value={subjectId} />
            <input type="hidden" name="mode" value="manual" />
            <div className="row">
              <div><label>Date</label><input type="date" name="date" defaultValue={todayIST()} /></div>
              <div><label>Questions</label><input type="number" name="count" min="1" max="30" defaultValue={10} /></div>
            </div>
            <div><label>Total marks</label><input type="number" name="total_marks" min="1" max="200" defaultValue={10} /></div>
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Creating blank test…">Create blank test</SubmitButton></div>
          </form>
        </>
      )}

      <div className="card">
        <h2>Previous class tests</h2>
        {(tests || []).length === 0 && <p className="muted">None yet.</p>}
        {(tests || []).map((t) => (
          <div key={t.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 4px", borderBottom: "1px solid var(--line)" }}>
            <Link href={`/class-tests/${t.id}`}><b>{t.title}</b><br /><span className="muted">{t.worksheet_date} · {t.subjects?.name || ""}</span></Link>
            <span className="tag">Class test</span>
          </div>
        ))}
      </div>
    </>
  );
}

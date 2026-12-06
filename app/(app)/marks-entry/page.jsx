import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { saveMarks } from "./actions";
import SubmitButton from "@/components/SubmitButton";

export default async function MarksEntry({ searchParams }) {
  const supabase = createClient();
  const testId = searchParams?.test || "";
  let test = null;
  let questions = [];
  let subjects = [];
  // Load all subjects once for the mark form
  const { data: subjList } = await supabase.from("subjects").select("*").order("name");
  subjects = subjList || [];
  // If test selected, load details
  if (testId) {
    const [{ data: t }, { data: w }] = await Promise.all([
      supabase.from("weekly_tests").select("*, students(name), topics(name)").eq("id", testId).single(),
      supabase.from("worksheets").select("id").eq("id", supabase.raw("SELECT worksheet_id FROM weekly_tests WHERE id = ?", [testId])).maybeSingle(),
    ]);
    test = t;
    const { data: qs } = await supabase.from("worksheet_questions").select("content").eq("worksheet_id", w?.worksheet_id).order("position");
    questions = qs || [];
  }
  const back = `/marks-entry`;
  return (
    <>
      <h1>Marks Entry</h1>
      {searchParams?.saved && <div className="card" style={{ background: "#ecfdf3", padding: 8 }}>Marks saved.</div>}
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <div className="card">
        <h2>Mark Test</h2>
        <p className="muted">Select a weekly test to enter marks.</p>
        <form className="row" method="get">
          <div><label>Test</label>
            <select name="test" defaultValue={testId || ""}>
              <option value="">Select test</option>
              {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <button className="btn sec">Load test</button>
        </form>
      </div>
      {test && (
        <div className="card">
          <h3>{test.students?.name}’s Test • {test.week_start} → {test.week_end}</h3>
          <p>{questions.length} questions</p>
          <form action={saveMarks}>
            <input type="hidden" name="test_id" value={test.id} />
            <div className="row">
              {subjects.map((s) => (
                <div key={s.id}>
                  <label>{s.name} (out of 10)</label>
                  <input type="number" name={`subj_${s.id}`} min="0" max="10" placeholder="0" />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12 }}><SubmitButton>Save marks</SubmitButton></div>
          </form>
        </div>
      )}
      <div style={{ marginTop: 16 }}><Link className="btn" href="/">← Back to Dashboard</Link></div>
    </>
  );
}
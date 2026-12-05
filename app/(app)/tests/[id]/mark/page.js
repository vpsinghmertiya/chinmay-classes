import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { markWeeklyTest, clearMarks, deleteWeeklyTest } from "../../actions";
import QuestionView from "@/components/QuestionView";
import PdfSheet from "@/components/PdfSheet";
import PrintButton from "@/components/PrintButton";
import SubmitButton from "@/components/SubmitButton";
import { paginate } from "@/lib/pdfLayout";

export default async function MarkTest({ params, searchParams }) {
  const supabase = createClient();
  const { data: t } = await supabase.from("weekly_tests")
    .select("*, students(name, classes(name))").eq("id", params.id).maybeSingle();
  if (!t) notFound();
  const { data: w } = t.worksheet_id
    ? await supabase.from("worksheets").select("id").eq("id", t.worksheet_id).maybeSingle()
    : { data: null };
  const { data: qs } = w
    ? await supabase.from("worksheet_questions").select("*, question_bank(topic_id, topics(subject_id, name))")
      .eq("worksheet_id", w.id).order("position")
    : { data: null };
  const questions = (qs || []).map((q) => q.content);

  // Group questions by subject (via question_bank → topic → subject)
  const groups = {};
  (qs || []).forEach((q) => {
    const g = q.question_bank?.topics;
    const key = g?.subject_id || "general";
    (groups[key] ||= { name: g?.name || "General", count: 0 });
    groups[key].count++;
  });
  const subjectGroups = Object.entries(groups).filter(([k]) => k !== "general");
  const { data: existing } = await supabase.from("test_results").select("*, subjects(name)").eq("weekly_test_id", t.id);
  const marked = existing || [];

  const meta = {
    title: "Weekly Assessment Test", studentName: t.students?.name || "", className: t.students?.classes?.name || "",
    subjectName: subjectGroups.map(([, g]) => g.name).join(", ") || "Mixed",
    date: t.week_end, topicName: "This week's topics", note: null,
  };
  const pages = paginate(questions, false);

  return (
    <>
      <p className="noprint"><Link href="/tests">← Weekly tests</Link></p>
      {searchParams?.error && <div className="err noprint">{searchParams.error}</div>}
      {searchParams?.saved && <div className="card noprint" style={{ background: "#ecfdf3", padding: 8 }}>Marks saved.</div>}

      <div className="card">
        <h1>{t.students?.name} · week {t.week_start} → {t.week_end}</h1>
        <p className="muted">{questions.length} questions · {Object.values(groups).map((g) => `${g.name} (${g.count})`).join(", ") || "—"}</p>
        {questions.length === 0 && <div className="err">No questions found for this test. Delete it and generate again after approving some worksheets.</div>}
      </div>

      {marked.length > 0 && (
        <div className="card noprint">
          <h2>Marks recorded</h2>
          {marked.map((r) => (
            <p key={r.id} style={{ display: "flex", justifyContent: "space-between", margin: "4px 0" }}>
              <span>{r.subjects?.name || "Test"}</span>
              <b>{r.marks_obtained} / {r.marks_total} ({Math.round((100 * Number(r.marks_obtained)) / Number(r.marks_total))}%)</b>
            </p>
          ))}
          <form action={clearMarks.bind(null, t.id)} style={{ marginTop: 8 }}>
            <button className="btn sec">Clear marks (re-mark)</button>
          </form>
        </div>
      )}

      {marked.length === 0 && questions.length > 0 && (
        <div className="card noprint">
          <h2>Mark the test</h2>
          <form action={markWeeklyTest.bind(null, t.id)}>
            <input type="hidden" name="subject_ids" value={subjectGroups.map(([k]) => k).join(",")} />
            <div className="row">
              {subjectGroups.map(([k, g]) => (
                <div key={k}>
                  <label>{g.name} — obtained / total</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input name={`obt_${k}`} type="number" min="0" step="any" placeholder="0" required />
                    <input name={`total_${k}`} type="number" min="1" step="any" defaultValue={g.count} required />
                  </div>
                </div>
              ))}
            </div>
            <p className="muted">Default total per subject = its question count (1 mark each). Change it if you weight differently.</p>
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Saving marks…">Save marks</SubmitButton></div>
          </form>
        </div>
      )}

      <div className="card noprint">
        <h2>Questions (with answers)</h2>
        {(qs || []).map((q, i) => <QuestionView key={q.id} q={q.content} n={i + 1} showAnswer />)}
      </div>

      {questions.length > 0 && (
        <>
          <PrintButton />
          <div aria-hidden style={{ position: "absolute", left: -10000, top: 0 }}>
            <PdfSheet pages={pages} meta={meta} answers={false} />
          </div>
        </>
      )}

      <form action={deleteWeeklyTest.bind(null, t.id)} className="noprint" style={{ marginTop: 12 }}>
        <button className="btn danger" style={{ width: "100%" }}>Delete this test</button>
      </form>
    </>
  );
}

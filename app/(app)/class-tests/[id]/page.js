import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuestionView from "@/components/QuestionView";
import PdfSheet from "@/components/PdfSheet";
import PrintButton from "@/components/PrintButton";
import SubmitButton from "@/components/SubmitButton";
import { paginate } from "@/lib/pdfLayout";
import { saveGroupMarks, deleteGroupTest } from "../actions";

export default async function GroupTestPage({ params, searchParams }) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, subjects(name), topics(name)")
    .eq("id", params.id).is("student_id", null).maybeSingle();
  if (!w) notFound();
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", w.id).order("position");
  const questions = (qs || []).map((q) => q.content);

  // Students of this class: for AI tests use topic's class, for manual tests use URL param
  const classId = searchParams?.class ? Number(searchParams.class) : (w.topic_id ? (await supabase.from("topics").select("class_id").eq("id", w.topic_id).maybeSingle()).data?.class_id : null);
  const { data: students } = classId != null
    ? await supabase.from("students").select("id,name").eq("class_id", classId).eq("active", true).order("name")
    : { data: [] };

  // Existing marks for this test (keyed by student)
  const { data: marks } = await supabase.from("class_test_marks").select("*").eq("worksheet_id", w.id);
  const markByStudent = Object.fromEntries((marks || []).map((m) => [m.student_id, m]));

  const meta = {
    title: w.title, studentName: "Name: ____________", className: "", subjectName: w.subjects?.name || "",
    date: w.worksheet_date, topicName: "Class test", note: w.teaching_note,
  };
  const pages = paginate(questions, !!w.teaching_note);

  return (
    <>
      {searchParams?.saved && <div className="card noprint" style={{ background: "#ecfdf3", padding: 8 }}>Marks saved.</div>}
      {searchParams?.error && <div className="err noprint">{searchParams.error}</div>}

      <div className="card">
        <h1>{w.title}</h1>
        <p className="muted">{questions.length} questions · {w.worksheet_date}</p>
      </div>

      <div className="card noprint">
        <h2>Marks (enter total obtained per student, out of {w.total_marks || questions.length})</h2>
        {(students || []).length === 0 && <p className="muted">No active students in this class.</p>}
        <form action={saveGroupMarks.bind(null, w.id)}>
          {(students || []).map((s) => (
            <div key={s.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ flex: 1 }}>{s.name}</span>
              <input style={{ width: 110 }} type="number" min="0" max={w.total_marks || questions.length} step="any"
                name={`m_${s.id}`} placeholder="—"
                defaultValue={markByStudent[s.id]?.marks_obtained ?? ""} />
            </div>
          ))}
          {(students || []).length > 0 && (
            <div style={{ marginTop: 12 }}><SubmitButton pendingText="Saving marks…">Save marks</SubmitButton></div>
          )}
        </form>
      </div>

      <div className="card">
        <h2>Questions (with answers — teacher copy)</h2>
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

      <form action={deleteGroupTest.bind(null, w.id)} className="noprint" style={{ marginTop: 12 }}>
        <button className="btn danger" style={{ width: "100%" }}>Delete this class test</button>
      </form>
      <p className="noprint" style={{ marginTop: 10 }}><Link href="/class-tests">← All class tests</Link></p>
    </>
  );
}

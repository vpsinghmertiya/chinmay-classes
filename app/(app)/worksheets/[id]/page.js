import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuestionView from "@/components/QuestionView";
import { removeQuestion, discardWorksheet } from "../actions";
import WorksheetPdfTools from "@/components/WorksheetPdfTools";

export default async function WorksheetPage({ params, searchParams }) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, students(name, classes(name)), subjects(name), topics(name)").eq("id", params.id).maybeSingle();
  if (!w) notFound();
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", w.id).order("position");
  const draft = w.status === "draft";
  return (
    <>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <div className="card">
        <p style={{ textAlign: "center", margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: ".08em" }}>CHINMAY CLASSES</p>
        <p style={{ textAlign: "center", margin: "2px 0 12px" }}>{w.title}</p>
        <p style={{ lineHeight: 1.8, margin: 0 }}>
          Student Name: <b>{w.students?.name}</b><br />Class: <b>{w.students?.classes?.name}</b> · Subject: <b>{w.subjects?.name}</b><br />
          Date: <b>{w.worksheet_date}</b><br />Topic: <b>{w.topics?.name}</b>
        </p>
        <p className="muted">Instructions: Complete all questions carefully.</p>
        {w.teaching_note && <div className="card" style={{ background: "#fffaeb" }}><b>Teacher's explanation:</b> {w.teaching_note}</div>}
        {(qs || []).map((q, i) => (
          <div key={q.id}>
            <QuestionView q={q.content} n={i + 1} showAnswer />
            {draft && <form action={removeQuestion.bind(null, w.id, q.id)}><button className="btn sec" style={{ padding: "2px 10px", margin: "4px 0" }}>Remove this question</button></form>}
          </div>
        ))}
      </div>
      <WorksheetPdfTools
        w={{ id: w.id, student_id: w.student_id, status: w.status, pdf_path: w.pdf_path, answer_key_path: w.answer_key_path }}
        meta={{ title: w.title, studentName: w.students?.name || "", className: w.students?.classes?.name || "", subjectName: w.subjects?.name || "", date: w.worksheet_date, topicName: w.topics?.name || "", note: w.teaching_note }}
        questions={(qs || []).map((q) => q.content)} />
      {draft ? (
        <form action={discardWorksheet.bind(null, w.id)}><button className="btn danger" style={{ width: "100%" }}>Discard this draft</button></form>
      ) : <p><Link href={`/students/${w.student_id}`}>← Back to student</Link></p>}
    </>
  );
}

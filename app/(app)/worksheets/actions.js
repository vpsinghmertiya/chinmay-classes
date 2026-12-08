"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

export async function removeQuestion(worksheetId, qid) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets").select("status").eq("id", worksheetId).single();
  if (w?.status === "draft") await supabase.from("worksheet_questions").delete().eq("id", qid).eq("worksheet_id", worksheetId);
  revalidatePath(`/worksheets/${worksheetId}`);
  redirect(`/worksheets/${worksheetId}`);
}

export async function discardWorksheet(worksheetId) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets").select("student_id,subject_id,status").eq("id", worksheetId).single();
  if (w?.status === "draft") await supabase.from("worksheets").delete().eq("id", worksheetId);
  redirect(w ? `/students/${w.student_id}` : "/students");
}

export async function approveWithPdf(worksheetId, pdfPath, keyPath) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets").select("*").eq("id", worksheetId).single();
  if (!w) return { error: "Worksheet not found" };
  if (w.status !== "draft") return { error: "Worksheet was already approved" };
  if (!String(pdfPath).startsWith(w.student_id + "/") || !String(keyPath).startsWith(w.student_id + "/")) return { error: "Invalid PDF path" };
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", worksheetId).order("position");
  if (!qs?.length) return { error: "Worksheet has no questions" };
  const { data: subj } = await supabase.from("subjects").select("language").eq("id", w.subject_id).single();

  const { error } = await supabase.from("worksheets").update({ status: "assigned", pdf_path: pdfPath, answer_key_path: keyPath }).eq("id", worksheetId).eq("status", "draft");
  if (error) return { error: error.message };
  const { error: re } = await supabase.from("daily_learning_records").insert({
    student_id: w.student_id, subject_id: w.subject_id, record_date: todayIST(), topic_id: w.topic_id,
    worksheet_id: w.id, status: "assigned", questions_total: qs.length, next_topic_id: w.topic_id,
  });
  if (re) return { error: re.message };
  await supabase.from("question_bank").insert(qs.map((q) => ({
    topic_id: w.topic_id, question_type: q.content.type, difficulty: w.difficulty || 1,
    language: subj?.language || "English", content: q.content, answer: q.answer, source: "ai", approved: true,
  })));
  revalidatePath(`/worksheets/${worksheetId}`); revalidatePath(`/students/${w.student_id}`); revalidatePath("/");
  return { ok: true };
}

export async function savePdfPaths(worksheetId, pdfPath, keyPath) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets").select("student_id").eq("id", worksheetId).single();
  if (!w || !String(pdfPath).startsWith(w.student_id + "/")) return { error: "Invalid worksheet or path" };
  const { error } = await supabase.from("worksheets").update({ pdf_path: pdfPath, answer_key_path: keyPath }).eq("id", worksheetId);
  if (error) return { error: error.message };
  revalidatePath(`/worksheets/${worksheetId}`);
  return { ok: true };
}

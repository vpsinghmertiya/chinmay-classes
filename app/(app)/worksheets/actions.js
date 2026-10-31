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

export async function approveWorksheet(worksheetId) {
  const supabase = createClient();
  const back = `/worksheets/${worksheetId}`;
  const { data: w } = await supabase.from("worksheets").select("*").eq("id", worksheetId).single();
  if (!w || w.status !== "draft") redirect(back);
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", worksheetId).order("position");
  if (!qs?.length) redirect(back + "?error=" + encodeURIComponent("Worksheet has no questions"));
  const { data: subj } = await supabase.from("subjects").select("language").eq("id", w.subject_id).single();

  const { error } = await supabase.from("worksheets").update({ status: "assigned" }).eq("id", worksheetId).eq("status", "draft");
  if (error) redirect(back + "?error=" + encodeURIComponent(error.message));
  const { error: re } = await supabase.from("daily_learning_records").insert({
    student_id: w.student_id, subject_id: w.subject_id, record_date: todayIST(), topic_id: w.topic_id,
    worksheet_id: w.id, status: "assigned", questions_total: qs.length, next_topic_id: w.topic_id,
  });
  if (re) redirect(back + "?error=" + encodeURIComponent(re.message));
  // Approved AI questions go to the reusable question bank
  await supabase.from("question_bank").insert(qs.map((q) => ({
    topic_id: w.topic_id, question_type: q.content.type, difficulty: w.difficulty || 1,
    language: subj?.language || "English", content: q.content, answer: q.answer, source: "ai", approved: true,
  })));
  revalidatePath(back); revalidatePath(`/students/${w.student_id}`); revalidatePath("/");
  redirect(back + "?approved=1");
}

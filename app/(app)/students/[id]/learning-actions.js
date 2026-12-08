"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ASSESSED } from "@/lib/progression";
import { todayIST } from "@/lib/dates";

const num = (v) => (v === null || v === "" || v === undefined ? null : Number(v));

export async function recordLearning(studentId, subjectId, formData) {
  const supabase = createClient();
  const back = `/students/${studentId}`;
  const topic_id = String(formData.get("topic_id") || "");
  const status = String(formData.get("status") || "");
  const override = String(formData.get("next_topic_id") || "");
  if (!topic_id || !status) redirect(back + "?error=" + encodeURIComponent("Choose a topic and a status"));
  const done = num(formData.get("questions_completed"));
  const total = num(formData.get("questions_total"));
  if (done !== null && total !== null && done > total) redirect(back + "?error=" + encodeURIComponent("Completed cannot be more than total"));

  const { data: topic, error: te } = await supabase.from("topics").select("id,class_id,subject_id,sequence").eq("id", topic_id).single();
  if (te || !topic) redirect(back + "?error=" + encodeURIComponent("Topic not found"));

  // Teacher override wins. Otherwise advance only when marked learned.
  let next_topic_id = topic_id;
  if (override) next_topic_id = override;
  else if (status === "learned") {
    const { data: nx } = await supabase.from("topics").select("id").eq("class_id", topic.class_id)
      .eq("subject_id", topic.subject_id).gt("sequence", topic.sequence).order("sequence").limit(1);
    next_topic_id = nx?.[0]?.id || topic_id;
  }

  const date = String(formData.get("record_date") || "") || todayIST();
  const { error } = await supabase.from("daily_learning_records").insert({
    student_id: studentId, subject_id: subjectId, record_date: date, topic_id, status,
    questions_completed: done, questions_total: total,
    teacher_assessment: String(formData.get("note") || "").trim() || null, next_topic_id,
  });
  if (error) redirect(back + "?error=" + encodeURIComponent(error.message));

  if (ASSESSED.includes(status)) {
    const { data: ex } = await supabase.from("student_topic_progress").select("attempts").eq("student_id", studentId).eq("topic_id", topic_id).maybeSingle();
    const { error: pe } = await supabase.from("student_topic_progress").upsert({
      student_id: studentId, topic_id, status, attempts: (ex?.attempts || 0) + 1,
      last_assessed: date, updated_at: new Date().toISOString(),
    }, { onConflict: "student_id,topic_id" });
    if (pe) redirect(back + "?error=" + encodeURIComponent(pe.message));
  }
  revalidatePath(back); revalidatePath("/");
  redirect(back + "?saved=1");
}

export async function deleteRecord(studentId, recordId) {
  const supabase = createClient();
  const back = `/students/${studentId}`;
  const { data: rec } = await supabase.from("daily_learning_records").select("topic_id").eq("id", recordId).maybeSingle();
  const { error } = await supabase.from("daily_learning_records").delete().eq("id", recordId);
  if (error) redirect(back + "?error=" + encodeURIComponent(error.message));
  if (rec?.topic_id) {
    // Recompute this topic's progress from the records that remain.
    const { data: left } = await supabase.from("daily_learning_records").select("status,record_date")
      .eq("student_id", studentId).eq("topic_id", rec.topic_id).in("status", ASSESSED)
      .order("record_date", { ascending: false }).order("created_at", { ascending: false });
    if (!left || left.length === 0) {
      await supabase.from("student_topic_progress").delete().eq("student_id", studentId).eq("topic_id", rec.topic_id);
    } else {
      await supabase.from("student_topic_progress").upsert({
        student_id: studentId, topic_id: rec.topic_id, status: left[0].status, attempts: left.length,
        last_assessed: left[0].record_date, updated_at: new Date().toISOString(),
      }, { onConflict: "student_id,topic_id" });
    }
  }
  revalidatePath(back); revalidatePath("/");
  redirect(back);
}

export async function addObservation(studentId, formData) {
  const supabase = createClient();
  const text = String(formData.get("observation") || "").trim();
  const subject = String(formData.get("subject_id") || "");
  if (!text) redirect(`/students/${studentId}?error=` + encodeURIComponent("Write an observation first"));
  const { error } = await supabase.from("teacher_observations").insert({ student_id: studentId, subject_id: subject || null, observation: text });
  if (error) redirect(`/students/${studentId}?error=` + encodeURIComponent(error.message));
  revalidatePath(`/students/${studentId}`);
  redirect(`/students/${studentId}?saved=1`);
}

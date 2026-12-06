"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

export async function recordClassProgress(formData) {
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const subjectId = String(formData.get("subject_id") || "");
  const topicId = String(formData.get("topic_id") || "");
  const status = String(formData.get("status") || "learned");
  const back = `/class-progress`;
  if (!subjectId || !topicId || Number.isNaN(classId)) {
    redirect(back + "?error=" + encodeURIComponent("Select class, subject and topic"));
  }
  const date = String(formData.get("date") || "") || todayIST();
  // Fetch all active students in this class
  const { data: students, error: studentsErr } = await supabase
    .from("students")
    .select("id")
    .eq("class_id", classId)
    .eq("active", true);
  if (studentsErr) redirect(back + "?error=" + encodeURIComponent(studentsErr.message));
  if (!students || students.length === 0) {
    redirect(back + "?error=" + encodeURIComponent("No active students in this class"));
  }
  // Insert learning records for ALL students in one batch
  const records = students.map((s) => ({
    student_id: s.id,
    subject_id: subjectId,
    record_date: date,
    topic_id: topicId,
    status: status,
    next_topic_id: topicId, // will be updated in loop
  }));
  const { error: insErr } = await supabase.from("daily_learning_records").insert(records);
  if (insErr) redirect(back + "?error=" + encodeURIComponent(insErr.message));
  // Update topic progress: mark each student's topic as the status given
  const progressUpserts = students.map((s) => ({
    student_id: s.id,
    topic_id: topicId,
    status: status,
    attempts: 1,
    last_assessed: date,
    updated_at: new Date().toISOString(),
  }));
  await supabase.from("student_topic_progress").upsert(progressUpserts, {
    onConflict: "student_id,topic_id",
  });
  revalidatePath(back);
  redirect(back + "?saved=1&class=" + classId + "&subject=" + subjectId);
}
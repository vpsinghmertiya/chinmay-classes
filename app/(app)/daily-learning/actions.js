"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createDailyLearningRecord(formData) {
  const supabase = createClient();

  const studentId = formData.get("student_id");
  const classId = formData.get("class_id");
  const subjectId = formData.get("subject_id");
  const topicId = formData.get("topic_id");
  const plannedActivity = formData.get("planned_activity")?.toString().trim() || "";
  const teacherRemarks = formData.get("teacher_remarks")?.toString().trim() || "";

  if (!studentId || !classId || !subjectId || !topicId) {
    redirect("/daily-learning?error=" + encodeURIComponent("All fields are required"));
  }

  const recordDate = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase.from("daily_learning_records").insert({
    student_id: studentId,
    subject_id: subjectId,
    topic_id: topicId,
    record_date: recordDate,
    planned_activity: plannedActivity,
    teacher_assessment: teacherRemarks,
    status: "assigned"
  }).select().single();

  if (error) {
    redirect("/daily-learning?error=" + encodeURIComponent(error.message));
  }

  revalidatePath("/daily-learning");
  revalidatePath("/");
  redirect("/daily-learning");
}

"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createTestResult(formData) {
  const supabase = createClient();

  const weeklyTestId = formData.get("weekly_test_id");
  const studentId = formData.get("student_id");
  const subjectId = formData.get("subject_id");
  const topicId = formData.get("topic_id");
  const marksObtained = Number(formData.get("marks_obtained") || 0);
  const marksTotal = Number(formData.get("marks_total") || 0);

  if (!weeklyTestId || !studentId || !subjectId || marksTotal <= 0) {
    redirect("/tests?error=" + encodeURIComponent("All fields are required"));
  }

  const { error } = await supabase.from("test_results").insert({
    weekly_test_id: weeklyTestId,
    student_id: studentId,
    subject_id: subjectId,
    topic_id: topicId,
    marks_obtained: marksObtained,
    marks_total: marksTotal
  });

  if (error) {
    redirect("/tests?error=" + encodeURIComponent(error.message));
  }

  revalidatePath("/tests");
  revalidatePath(`/students/${studentId}`);
  revalidatePath(`/students/${studentId}/report`);
  redirect(`/tests/${weeklyTestId}/mark?saved=1`);
}

export async function updateTestResult(resultId, formData) {
  const supabase = createClient();

  const marksObtained = Number(formData.get("marks_obtained") || 0);
  const marksTotal = Number(formData.get("marks_total") || 0);

  const { error } = await supabase.from("test_results").update({
    marks_obtained: marksObtained,
    marks_total: marksTotal
  }).eq("id", resultId);

  if (error) {
    redirect(`/tests/${resultId}/edit?error=` + encodeURIComponent(error.message));
  }

  revalidatePath("/tests");
  revalidatePath(`/students`);
  redirect(`/tests/${resultId}/edit?saved=1`);
}

export async function deleteTestResult(resultId) {
  const supabase = createClient();

  // Get student id before deleting
  const { data: result } = await supabase.from("test_results").select("student_id").eq("id", resultId).maybeSingle();
  const studentId = result?.student_id;

  const { error } = await supabase.from("test_results").delete().eq("id", resultId);

  if (error) {
    redirect(`/tests?error=` + encodeURIComponent(error.message));
  }

  revalidatePath("/tests");
  if (studentId) {
    revalidatePath(`/students/${studentId}`);
  }
  redirect("/tests");
}

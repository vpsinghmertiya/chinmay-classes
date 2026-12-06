"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveMarks(formData) {
  const supabase = createClient();
  const testId = String(formData.get("test_id") || "");
  if (!testId) redirect("/marks-entry?error=" + encodeURIComponent("Select a test first"));

  // Collect marks rows: subject IDs come from checkboxes name="subj_<id>" value="marks"
  const rows = [];
  for (const [key, val] of formData.entries()) {
    if (key.startsWith("subj_")) {
      const subjId = key.replace("subj_", "");
      const marks = Number(val);
      if (!Number.isNaN(marks) && marks >= 0) {
        rows.push({ weekly_test_id: testId, subject_id: subjId, marks_obtained: marks, marks_total: 10 });
      }
    }
  }
  if (!rows.length) redirect("/marks-entry?error=" + encodeURIComponent("Enter at least one score"));
  // Upsert test_results
  const { error } = await supabase.from("test_results").insert(rows);
  if (error) redirect("/marks-entry?error=" + encodeURIComponent(error.message));
  await supabase.from("weekly_tests").update({ status: "marked" }).eq("id", testId);
  revalidatePath("/marks-entry");
  redirect("/marks-entry?saved=1&test=" + testId);
}
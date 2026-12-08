"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addTopic(formData) {
  const supabase = createClient();
  const class_id = Number(formData.get("class_id"));
  const subject_id = String(formData.get("subject_id") || "");
  const name = String(formData.get("name") || "").trim();
  if (!name || !subject_id || Number.isNaN(class_id)) redirect("/topics?error=" + encodeURIComponent("Class, subject and name are required"));
  const { data: last } = await supabase.from("topics").select("sequence").eq("class_id", class_id).eq("subject_id", subject_id).order("sequence", { ascending: false }).limit(1);
  const { error } = await supabase.from("topics").insert({
    class_id, subject_id, name, sequence: (last?.[0]?.sequence || 0) + 1,
    chapter: String(formData.get("chapter") || "").trim() || null,
    learning_objective: String(formData.get("objective") || "").trim() || null,
  });
  if (error) redirect(`/topics?class=${class_id}&subject=${subject_id}&error=` + encodeURIComponent(error.message));
  revalidatePath("/topics");
  redirect(`/topics?class=${class_id}&subject=${subject_id}`);
}

export async function deleteTopic(id, back) {
  const supabase = createClient();
  const { error } = await supabase.from("topics").delete().eq("id", id);
  if (error) redirect(back + "&error=" + encodeURIComponent("Cannot delete: " + error.message));
  revalidatePath("/topics");
  redirect(back);
}

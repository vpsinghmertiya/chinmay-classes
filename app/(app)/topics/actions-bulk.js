"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addTopicsBulk(formData) {
  const supabase = createClient();
  const class_id = Number(formData.get("class_id"));
  const subject_id = String(formData.get("subject_id") || "");
  const names = [...new Set(String(formData.get("names") || "").split("\n").map((x) => x.trim()).filter(Boolean))].slice(0, 60);
  const back = `/topics?class=${class_id}&subject=${subject_id}`;
  if (!names.length || !subject_id || Number.isNaN(class_id)) redirect(back + "&error=" + encodeURIComponent("Type at least one topic, one per line"));
  const { data: last } = await supabase.from("topics").select("sequence").eq("class_id", class_id).eq("subject_id", subject_id).order("sequence", { ascending: false }).limit(1);
  const start = last?.[0]?.sequence || 0;
  const { error } = await supabase.from("topics").upsert(
    names.map((name, i) => ({ class_id, subject_id, name, sequence: start + i + 1 })),
    { onConflict: "class_id,subject_id,name", ignoreDuplicates: true });
  if (error) redirect(back + "&error=" + encodeURIComponent(error.message));
  revalidatePath("/topics");
  redirect(back);
}

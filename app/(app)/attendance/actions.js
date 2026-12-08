"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveAttendance(date, formData) {
  const supabase = createClient();
  const rows = [];
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("s_") && ["present", "absent", "late"].includes(String(v)))
      rows.push({ student_id: k.slice(2), attendance_date: date, status: String(v) });
  }
  if (!rows.length) redirect(`/attendance?date=${date}&error=` + encodeURIComponent("No students to save"));
  const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "student_id,attendance_date" });
  if (error) redirect(`/attendance?date=${date}&error=` + encodeURIComponent(error.message));
  revalidatePath("/attendance"); revalidatePath("/");
  redirect(`/attendance?date=${date}&saved=1`);
}

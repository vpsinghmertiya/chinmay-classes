"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

async function resolveSchool(supabase, name) {
  const n = (name || "").trim();
  if (!n) return null;
  const { data: found } = await supabase.from("schools").select("id").ilike("name", n).maybeSingle();
  if (found) return found.id;
  const { data, error } = await supabase.from("schools").insert({ name: n }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

function parse(formData) {
  return {
    name: String(formData.get("name") || "").trim(),
    class_id: Number(formData.get("class_id")),
    school: String(formData.get("school") || ""),
    joining_date: formData.get("joining_date") || undefined,
    learning_level: String(formData.get("learning_level") || "Beginner"),
    notes: String(formData.get("notes") || "").trim() || null,
    monthly_fee: Math.max(0, Number(formData.get("monthly_fee")) || 0),
    subjects: formData.getAll("subjects").map(String),
  };
}

async function saveSubjects(supabase, studentId, subjectIds) {
  await supabase.from("student_subjects").delete().eq("student_id", studentId);
  if (subjectIds.length) {
    const { error } = await supabase.from("student_subjects")
      .insert(subjectIds.map((s) => ({ student_id: studentId, subject_id: s })));
    if (error) throw new Error(error.message);
  }
}

export async function createStudent(formData) {
  const supabase = createClient();
  const f = parse(formData);
  if (!f.name || Number.isNaN(f.class_id)) redirect("/students/new?error=" + encodeURIComponent("Name and class are required"));
  let id;
  try {
    const school_id = await resolveSchool(supabase, f.school);
    const row = { name: f.name, class_id: f.class_id, school_id, learning_level: f.learning_level, notes: f.notes, monthly_fee: f.monthly_fee };
    if (f.joining_date) row.joining_date = f.joining_date;
    const { data, error } = await supabase.from("students").insert(row).select("id").single();
    if (error) throw new Error(error.message);
    id = data.id;
    await saveSubjects(supabase, id, f.subjects);
  } catch (e) {
    redirect("/students/new?error=" + encodeURIComponent(e.message));
  }
  revalidatePath("/students"); revalidatePath("/");
  redirect("/students/" + id);
}

export async function updateStudent(id, formData) {
  const supabase = createClient();
  const f = parse(formData);
  try {
    const school_id = await resolveSchool(supabase, f.school);
    const row = { name: f.name, class_id: f.class_id, school_id, learning_level: f.learning_level, notes: f.notes, monthly_fee: f.monthly_fee };
    if (f.joining_date) row.joining_date = f.joining_date;
    const { error } = await supabase.from("students").update(row).eq("id", id);
    if (error) throw new Error(error.message);
    await saveSubjects(supabase, id, f.subjects);
  } catch (e) {
    redirect(`/students/${id}/edit?error=` + encodeURIComponent(e.message));
  }
  revalidatePath("/students"); revalidatePath("/");
  redirect("/students/" + id);
}

export async function deleteStudent(id) {
  const supabase = createClient();
  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) redirect(`/students/${id}?error=` + encodeURIComponent(error.message));
  revalidatePath("/students"); revalidatePath("/");
  redirect("/students");
}

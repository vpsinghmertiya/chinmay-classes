import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import StudentForm from "@/components/StudentForm";
import { updateStudent } from "../../actions";

export default async function EditStudent({ params, searchParams }) {
  const supabase = createClient();
  const { data: student } = await supabase.from("students").select("*, schools(name)").eq("id", params.id).maybeSingle();
  if (!student) notFound();
  const [{ data: classes }, { data: subjects }, { data: ss }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("student_subjects").select("subject_id").eq("student_id", params.id),
  ]);
  return (
    <div className="card">
      <h1>Edit {student.name}</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <StudentForm action={updateStudent.bind(null, params.id)} classes={classes || []} subjects={subjects || []}
        student={student} selectedSubjects={(ss || []).map((x) => x.subject_id)} schoolName={student.schools?.name || ""} submitLabel="Update student" />
    </div>
  );
}

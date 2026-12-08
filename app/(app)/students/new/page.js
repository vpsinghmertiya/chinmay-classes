import { createClient } from "@/lib/supabase/server";
import StudentForm from "@/components/StudentForm";
import { createStudent } from "../actions";

export default async function NewStudent({ searchParams }) {
  const supabase = createClient();
  const [{ data: classes }, { data: subjects }] = await Promise.all([
    supabase.from("classes").select("*").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
  ]);
  return (
    <div className="card">
      <h1>Add student</h1>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      <StudentForm action={createStudent} classes={classes || []} subjects={subjects || []} submitLabel="Save student" />
    </div>
  );
}

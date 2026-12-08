import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import StudentForm from "@/components/StudentForm";
import { updateStudent } from "../../actions";
import Link from "next/link";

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
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-6)' }}>
      <div className="card" style={{ maxWidth: 600, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
          <h1 className="page-title" style={{ margin: 0 }}>Edit {student.name}</h1>
          <Link href={`/students/${params.id}`} className="btn btn--ghost btn--sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"/>
              <polyline points="12 19 5 12 12 5"/>
            </svg>
          </Link>
        </div>

        {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>{searchParams.error}</div>}

        <StudentForm
          action={updateStudent.bind(null, params.id)}
          classes={classes || []}
          subjects={subjects || []}
          student={student}
          selectedSubjects={(ss || []).map((x) => x.subject_id)}
          schoolName={student.schools?.name || ""}
          submitLabel="Update student"
        />
      </div>
    </div>
  );
}
import Link from "next/link";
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
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-6)' }}>
      <div className="card" style={{ maxWidth: 600, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
          <h1 className="page-title" style={{ margin: 0 }}>Add student</h1>
          <Link href="/students" className="btn btn--ghost btn--sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"/>
              <polyline points="12 19 5 12 12 5"/>
            </svg>
          </Link>
        </div>

        {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>{searchParams.error}</div>}

        <StudentForm action={createStudent} classes={classes || []} subjects={subjects || []} submitLabel="Save student" />
      </div>
    </div>
  );
}
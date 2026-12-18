import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteWeeklyTest, saveWeeklyTestMarks } from "../../actions";
import SubmitButton from "@/components/SubmitButton";
import ConfirmDeleteButton from "@/components/ConfirmDeleteButton";

export default async function MarkTest({ params, searchParams }) {
  const supabase = createClient();
  const { data: test, error } = await supabase.from("weekly_tests")
    .select("id,student_id,week_start,week_end,status,subject_snapshot,feedback,verdict,students(name,classes(name))")
    .eq("id", params.id).maybeSingle();
  if (error || !test) notFound();

  const subjects = Array.isArray(test.subject_snapshot) ? test.subject_snapshot : [];
  const { data: savedResults, error: resultsError } = await supabase.from("test_results")
    .select("id,subject_id,marks_obtained,marks_total").eq("weekly_test_id", test.id);
  if (resultsError) {
    throw new Error("Could not load saved weekly-test marks. Please refresh and try again.");
  }
  const resultBySubject = Object.fromEntries((savedResults || []).map((row) => [row.subject_id, row]));

  return (
    <>
      <p className="noprint" style={{ marginBottom: "var(--space-4)" }}>
        <Link href="/tests" style={{ color: "var(--teal)", textDecoration: "none" }}>← Weekly tests</Link>
      </p>

      <div style={{ marginBottom: "var(--space-5)" }}>
        <h1 className="page-title">Weekly test marks</h1>
        <p className="page-subtitle">
          {test.students?.name || "Student"} · {test.students?.classes?.name || "Class"} · {test.week_start} to {test.week_end}
        </p>
      </div>

      {searchParams?.error && <div className="alert alert--danger" style={{ marginBottom: "var(--space-4)" }}>{searchParams.error}</div>}
      {searchParams?.saved && <div className="alert alert--success" style={{ marginBottom: "var(--space-4)" }}>Marks and feedback saved successfully.</div>}

      <div className="card" style={{ marginBottom: "var(--space-5)" }}>
        <div className="card-header">
          <h2 className="card-title">Subject marks</h2>
          <span className={`badge ${test.status === "marked" ? "badge--success" : "badge--warning"}`}>
            {test.status === "marked" ? "Marked" : "Needs marking"}
          </span>
        </div>

        {subjects.length === 0 ? (
          <div className="alert alert--warning">
            This older test has no subject snapshot. The migration should backfill subjects from saved results or learning records. If it remains empty, do not enter marks here; create a new test after selecting subjects.
          </div>
        ) : (
          <form action={saveWeeklyTestMarks.bind(null, test.id)}>
            <p className="text-muted" style={{ marginBottom: "var(--space-4)" }}>
              Subject names are saved with this test and will not change if Daily Learning or student subject assignments change. You can edit maximum marks and existing marks at any time.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              {subjects.map((subject) => {
                const sid = subject.subject_id;
                const saved = resultBySubject[sid];
                return (
                  <div key={sid} style={{ padding: "var(--space-4)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--surface-hover)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-3)" }}>
                      <strong>{subject.name}</strong>
                      <span className="text-muted" style={{ fontSize: "0.8rem" }}>
                        {subject.source === "daily_learning" ? `Daily Learning suggestion · ${subject.topic_count || 0} topic(s)` : subject.source === "legacy_result" ? "Existing saved result" : "Assigned subject"}
                      </span>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: "var(--space-3)" }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" htmlFor={`obt_${sid}`}>Marks obtained</label>
                        <input id={`obt_${sid}`} name={`obt_${sid}`} type="number" min="0" step="any"
                          defaultValue={saved ? saved.marks_obtained : ""}
                          placeholder="Not entered" className="form-input" />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" htmlFor={`total_${sid}`}>Maximum marks</label>
                        <input id={`total_${sid}`} name={`total_${sid}`} type="number" min="0.01" step="any"
                          defaultValue={saved?.marks_total ?? subject.max_marks ?? 100} required className="form-input" />
                      </div>
                    </div>
                    {saved && (
                      <p className="text-muted" style={{ fontSize: "0.82rem", marginTop: "var(--space-2)", marginBottom: 0 }}>
                        Saved: {saved.marks_obtained} / {saved.marks_total} ({Math.round(100 * Number(saved.marks_obtained) / Number(saved.marks_total))}%)
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="form-group" style={{ marginTop: "var(--space-4)" }}>
              <label htmlFor="feedback" className="form-label">Teacher feedback</label>
              <textarea id="feedback" name="feedback" rows={3} defaultValue={test.feedback || ""}
                className="form-input" style={{ width: "100%", padding: "10px", resize: "vertical" }}
                placeholder="Add a short note about strengths or areas to practise…" />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "var(--space-4)" }}>
              <SubmitButton pendingText="Saving marks…" className="btn btn--primary btn--lg">
                Save marks & update performance
              </SubmitButton>
            </div>
          </form>
        )}
      </div>

      {test.verdict && (
        <div className="card" style={{ marginBottom: "var(--space-5)" }}>
          <div className="card-header"><h2 className="card-title">Performance verdict</h2></div>
          <p style={{ margin: 0, lineHeight: 1.65 }}>{test.verdict}</p>
        </div>
      )}

      {savedResults.length > 0 && (
        <div className="card" style={{ marginBottom: "var(--space-5)" }}>
          <div className="card-header"><h2 className="card-title">Saved results</h2></div>
          <p className="text-muted" style={{ marginTop: 0 }}>
            Leave an obtained-marks field blank and save to clear that subject's result. Blank subjects are excluded from averages and comparisons; they are never treated as zero.
          </p>
          <p>{savedResults.length} subject result(s) currently saved.</p>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="card-title">Manage weekly test</h2></div>
        <p className="text-muted">Deleting this test permanently removes its saved subject marks too.</p>
        <ConfirmDeleteButton action={deleteWeeklyTest.bind(null, test.id)} />
      </div>
    </>
  );
}

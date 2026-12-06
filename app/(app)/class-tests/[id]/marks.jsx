import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { redirect } from "next/navigation";

export async function POST(req) {
  const formData = await req.formData();
  const testId = formData.get("test_id");
  const marksData = {};
  for (const [key, val] of formData.entries()) {
    if (key.startsWith("m_")) marksData[key] = Number(val) || 0;
  }

  const supabase = createClient();
  const { error } = await supabase.from("test_results").insert(
    Object.entries(marksData).map(([sid, m]) => ({
      weekly_test_id: testId,
      subject_id: sid.replace("m_", ""),
      marks_obtained: m,
      marks_total: 10,
    }))
  );

  if (error) {
    redirect(`/class-tests/results/${testId}?error=` + encodeURIComponent(error.message));
  }
  redirect(`/class-tests/results/${testId}?saved=1`);
}

export default async function MarksPage({ params, searchParams }) {
  const supabase = createClient();
  const testId = params.id;
  const [{ data: test }, { data: subjects }, { data: results }] = await Promise.all([
    supabase.from("weekly_tests").select("*, students(name)").eq("id", testId).single(),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("test_results").select("*").in("weekly_test_id", testId),
  ]);

  if (!test) {
    return <div><h1>Test not found</h1><Link href="/class-tests">← Back</Link></div>;
  }

  return (
    <div style={{ padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <h1>Mark Test — {test.students?.name}</h1>
      {searchParams?.saved && <p style={{ background: "#ecfdf3", padding: 8 }}>Marks saved.</p>}
      {searchParams?.error && <p style={{ background: "#fee", padding: 8 }}>{searchParams.error}</p>}

      <form method="POST">
        <input type="hidden" name="test_id" value={testId} />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {(subjects || []).map((s) => (
            <div key={s.id} style={{ padding: 8, border: "1px solid #ccc", borderRadius: 6 }}>
              <div>{s.name}</div>
              <input type="number" name={`m_${s.id}`} min="0" max="10" placeholder="0" />
            </div>
          ))}
        </div>
        <button type="submit" style={{ marginTop: 16 }}>Save Marks</button>
      </form>

      <div style={{ marginTop: 16 }}><Link href={`/class-tests/results/${testId}`}>View Results →</Link></div>
      <div style={{ marginTop: 16 }}><Link href="/class-tests">← Back to Tests</Link></div>
    </div>
  );
}
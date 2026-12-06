import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function ClassTestsPage({ searchParams }) {
  const supabase = createClient();
  const clsId = searchParams?.class || "";
  const [{ data: classes }, { data: subjects }, { data: topics }] = await Promise.all([
    supabase.from("classes").select("id,name").order("sort_order"),
    supabase.from("subjects").select("*").order("name"),
    supabase.from("topics").select("id,name,class_id,subject_id,sequence").order("name"),
  ]);

  const activeSubjectId = searchParams?.subject || (subjects?.[0]?.id || "");
  // Filter topics: must match subject AND class (or all classes if no class selected)
  const selectedTopics = (topics || [])
    .filter((t) => t.subject_id === activeSubjectId && (!clsId || t.class_id === Number(clsId)))
    .sort((a, b) => a.sequence - b.sequence);

  return (
    <div style={{ padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <h1>Class Tests</h1>
      {searchParams?.saved && <p style={{ background: "#ecfdf3", padding: 8, borderRadius: 6 }}>Test generated!</p>}
      {searchParams?.error && <p style={{ background: "#fee", padding: 8, borderRadius: 6 }}>{searchParams.error}</p>}

      <div style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
          <select name="class" defaultValue={clsId || ""}>
            <option value="">All classes</option>
            {(classes || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="subject" defaultValue={activeSubjectId}>
            {(subjects || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={() => window.location.href = `?class=${clsId || ""}&subject=${activeSubjectId}`}>Load topics</button>
        </div>
      </div>

      {selectedTopics.length > 0 && (
        <form action="/class-tests/generate" method="POST">
          <input type="hidden" name="class_id" value={clsId || ""} />
          <input type="hidden" name="subject_id" value={activeSubjectId} />
          <h3>Select Topics</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {selectedTopics.map((t) => (
              <label key={t.id} style={{ display: "flex", alignItems: "center", gap: 4, background: "#f6f7fb", padding: "4px 8px", borderRadius: 6 }}>
                <input type="checkbox" name="topic_ids" value={t.id} defaultChecked />
                {t.name}
              </label>
            ))}
          </div>
          <button type="submit">Generate Test PDF</button>
        </form>
      )}

      {selectedTopics.length === 0 && clsId && activeSubjectId && (
        <p>No topics found for this class/subject.</p>
      )}
    </div>
  );
}
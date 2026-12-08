import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { recommend, STATUS_LABEL } from "@/lib/progression";
import { defaultMode, defaultCount, baseDifficulty } from "@/lib/worksheet";
import { generateWorksheet } from "../actions";
import SubmitButton from "@/components/SubmitButton";

export const maxDuration = 60;

export default async function WorksheetSetup({ params, searchParams }) {
  const supabase = createClient();
  const [{ data: s }, { data: sub }] = await Promise.all([
    supabase.from("students").select("id,name,class_id,learning_level,classes(name)").eq("id", params.id).maybeSingle(),
    supabase.from("subjects").select("*").eq("id", params.subjectId).maybeSingle(),
  ]);
  if (!s || !sub) notFound();
  const [{ data: topics }, { data: recs }, { data: prog }] = await Promise.all([
    supabase.from("topics").select("id,name,sequence").eq("class_id", s.class_id).eq("subject_id", sub.id).order("sequence"),
    supabase.from("daily_learning_records").select("topic_id,status").eq("student_id", s.id).eq("subject_id", sub.id)
      .order("record_date", { ascending: false }).order("created_at", { ascending: false }).limit(1),
    supabase.from("student_topic_progress").select("topic_id,status").eq("student_id", s.id),
  ]);
  const progress = Object.fromEntries((prog || []).map((p) => [p.topic_id, p]));
  const last = recs?.[0];
  const rec = recommend(topics || [], progress, last);
  const mode = defaultMode(last?.status);
  let diff = baseDifficulty(s.learning_level);
  if (mode === "simple") diff = Math.max(1, diff - 1);
  const hasKey = !!process.env.GEMINI_API_KEY;
  return (
    <div className="card">
      <p><Link href={`/students/${s.id}`}>← {s.name}</Link></p>
      <h1>New worksheet: {sub.name}</h1>
      <p className="muted">{s.name} · {s.classes?.name} · {s.learning_level}{last ? ` · Last status: ${STATUS_LABEL[last.status]}` : ""}</p>
      {searchParams?.error && <div className="err">{searchParams.error}</div>}
      {!hasKey && <div className="err">GEMINI_API_KEY is not set in Vercel. Add it under Settings → Environment Variables, then redeploy.</div>}
      {(topics || []).length === 0 ? <p>No topics for this class and subject. Add them on the Topics page.</p> : (
        <form action={generateWorksheet.bind(null, s.id, sub.id)}>
          <p>Suggested: <b>{rec?.name}</b>. You can change anything below before generating.</p>
          <label>Topic</label>
          <select name="topic_id" defaultValue={rec?.id}>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.sequence}. {t.name}{progress[t.id] ? ` (${STATUS_LABEL[progress[t.id].status]})` : ""}</option>)}
          </select>
          <label>Type of worksheet</label>
          <select name="mode" defaultValue={mode}>
            <option value="new">New topic (Daily Learning Worksheet)</option>
            <option value="practice">Fresh practice, same level (Revision Worksheet)</option>
            <option value="simple">Simpler repeat with explanation (Revision Worksheet)</option>
          </select>
          <div className="row">
            <div><label>Difficulty (1 easy – 5 hard)</label><input name="difficulty" type="number" min="1" max="5" defaultValue={diff} /></div>
            <div><label>Number of questions</label><input name="count" type="number" min="5" max="15" defaultValue={defaultCount(s.classes?.name)} /></div>
          </div>
          <label>Extra instruction for the AI (optional)</label>
          <input name="teacher_note" placeholder="e.g. include more picture questions" />
          <div style={{ marginTop: 14 }}><SubmitButton disabled={!hasKey} pendingText="Generating… can take up to a minute, please wait">Generate worksheet</SubmitButton></div>
        </form>
      )}
    </div>
  );
}

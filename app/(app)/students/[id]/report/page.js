import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { recommend, STATUS_LABEL } from "@/lib/progression";
import { weeklyTopicCounts, breakdown } from "@/lib/report";
import { todayIST } from "@/lib/dates";
import { BarChart, StackedBar } from "@/components/Charts";
import PrintButton from "@/components/PrintButton";

export default async function Report({ params }) {
  const supabase = createClient();
  const { data: s } = await supabase.from("students").select("*, classes(name), schools(name)").eq("id", params.id).maybeSingle();
  if (!s) notFound();
  const { data: ss } = await supabase.from("student_subjects").select("subjects(id,name)").eq("student_id", s.id);
  const subjects = (ss || []).map((x) => x.subjects).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  const ids = subjects.map((x) => x.id);
  const [{ data: topics }, { data: prog }, { data: records }, { data: tests }, { data: classMarks }] = await Promise.all([
    ids.length ? supabase.from("topics").select("id,subject_id,name,sequence").eq("class_id", s.class_id).in("subject_id", ids).order("sequence") : { data: [] },
    supabase.from("student_topic_progress").select("topic_id,status").eq("student_id", s.id),
    supabase.from("daily_learning_records").select("subject_id,topic_id,status,record_date").eq("student_id", s.id).order("record_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
    ids.length ? supabase.from("weekly_tests").select("week_end, test_results(marks_obtained,marks_total)").eq("student_id", s.id).order("week_end").limit(12) : { data: [] },
    supabase.from("class_test_marks").select("worksheet_id,student_id,marks_obtained,marks_total").eq("student_id", s.id),
  ]);
  const progress = Object.fromEntries((prog || []).map((p) => [p.topic_id, p]));
  const today = todayIST();
  const rows = subjects.map((sub) => {
    const t = (topics || []).filter((x) => x.subject_id === sub.id);
    const recs = (records || []).filter((r) => r.subject_id === sub.id);
    return { sub, t, b: breakdown(t, progress), next: recommend(t, progress, recs[0]) };
  });
  const sum = (k) => rows.reduce((a, r) => a + r.b[k], 0);
  const mastered = rows.flatMap((r) => r.t.filter((x) => progress[x.id]?.status === "learned").map((x) => `${r.sub.name}: ${x.name}`));
  const revise = rows.flatMap((r) => r.t.filter((x) => ["needs_practice", "not_learned"].includes(progress[x.id]?.status)).map((x) => `${r.sub.name}: ${x.name} (${STATUS_LABEL[progress[x.id].status]})`));
  const testBars = [];
  if (tests?.length) {
    const weeklyTestBars = (tests || []).map((t) => {
      const o = (t.test_results || []).reduce((a, r) => a + Number(r.marks_obtained), 0);
      const tot = (t.test_results || []).reduce((a, r) => a + Number(r.marks_total), 0);
      return tot ? { label: t.week_end.slice(8) + "/" + t.week_end.slice(5, 7), value: Math.round((100 * o) / tot) } : null;
    }).filter(Boolean);
    testBars.push(...weeklyTestBars);
  }
  if (classMarks?.length) {
    // Load worksheets for class marks to get date & subject
    const worksheetIds = [...new Set((classMarks || []).map((m) => m.worksheet_id))];
    const { data: worksheets } = await supabase.from("worksheets").select("id,title,worksheet_date,subjects(name)").in("id", worksheetIds);
    const worksheetById = Object.fromEntries((worksheets || []).map((w) => [w.id, w]));
    // Aggregate per worksheet
    const byWorksheet = {};
    (classMarks || []).forEach((m) => {
      (byWorksheet[m.worksheet_id] ||= { o: 0, tot: 0, date: "", title: "" });
      byWorksheet[m.worksheet_id].o += Number(m.marks_obtained);
      byWorksheet[m.worksheet_id].tot += Number(m.marks_total);
      const ws = worksheetById[m.worksheet_id];
      byWorksheet[m.worksheet_id].date = ws?.worksheet_date || "";
      byWorksheet[m.worksheet_id].title = ws?.title || "";
    });
    testBars.push(...Object.values(byWorksheet).map((g) => ({
      label: (g.date || "").slice(8) + "/" + (g.date || "").slice(5, 7),
      value: g.tot ? Math.round((100 * g.o) / g.tot) : 0
    })));
  }
  return (
    <>
      <p className="noprint"><Link href={`/students/${s.id}`}>← {s.name}</Link></p>
      <div className="card">
        <p style={{ textAlign: "center", margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: ".08em" }}>CHINMAY CLASSES</p>
        <p style={{ textAlign: "center", margin: "2px 0 10px" }}>Student Progress Report</p>
        <p style={{ margin: 0, lineHeight: 1.7 }}><b>{s.name}</b> · {s.classes?.name} · {s.schools?.name || "—"}<br />Report date: {today}</p>
      </div>
      <div className="grid" style={{ marginBottom: 14 }}>
        <div className="card stat"><b>{sum("learned")}</b><span>Topics mastered</span></div>
        <div className="card stat"><b>{sum("needs_practice") + sum("not_learned")}</b><span>Need revision</span></div>
        <div className="card stat"><b>{sum("learned") + sum("needs_practice") + sum("not_learned") + sum("in_progress")}</b><span>Topics started</span></div>
        <div className="card stat"><b>{sum("total")}</b><span>Topics in class</span></div>
      </div>
      <div className="card">
        <h2>Subject-wise progress</h2>
        {rows.length === 0 && <p className="muted">No subjects selected.</p>}
        {rows.map((r) => (
          <div key={r.sub.id} style={{ marginBottom: 14 }}>
            <b>{r.sub.name}</b> <span className="muted">{r.b.learned} of {r.b.total} topics mastered</span>
            {r.b.total ? <StackedBar b={r.b} /> : <p className="muted">No topics for this class yet.</p>}
          </div>
        ))}
      </div>
      <div className="card">
        <h2>New topics mastered per week (last 8 weeks)</h2>
        <BarChart data={weeklyTopicCounts(records || [], "learned", 8, today)} color="#12805c" />
        <h2 style={{ marginTop: 16 }}>Test marks (%)</h2>
        {testBars.length ? <BarChart data={testBars} unit="%" max={100} /> : <p className="muted">No test marks recorded yet.</p>}
      </div>
      <div className="card">
        <h2>Topics mastered</h2>
        {mastered.length ? mastered.map((m, i) => <div key={i}>✓ {m}</div>) : <p className="muted">None yet.</p>}
        <h2 style={{ marginTop: 14 }}>Topics requiring revision</h2>
        {revise.length ? revise.map((m, i) => <div key={i}>• {m}</div>) : <p className="muted">None.</p>}
      </div>
      <div className="card">
        <h2>Recommended next learning targets</h2>
        {rows.map((r) => <div key={r.sub.id}><b>{r.sub.name}:</b> {r.next?.name || "—"}</div>)}
      </div>
      <PrintButton />
    </>
  );
}

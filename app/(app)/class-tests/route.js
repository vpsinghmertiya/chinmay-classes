import { createServerAction } from 'next/dist/server/future/route-modules/helpers';
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { redirect } from "next/navigation";

export async function POST(req) {
  const formData = await req.formData();
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const subjectId = String(formData.get("subject_id") || "");
  const topicsRaw = formData.getAll("topic_ids") || [];
  const date = String(formData.get("date") || "") || todayIST();
  const back = `/class-tests`;

  if (!classId) redirect(back + "?error=" + encodeURI("Select class"));
  if (!topicsRaw.length) redirect(back + "?error=" + encodeURI("Select at least one topic"));
  if (!subjectId) redirect(back + "?error=" + encodeURI("Select subject"));

  const [{ data: c }, { data: s }, { data: topics }] = await Promise.all([
    supabase.from("classes").select("id,name").eq("id", classId).single(),
    supabase.from("subjects").select("*").eq("id", subjectId).single(),
    supabase.from("topics").select("id,name").in("id", topicsRaw),
  ]);

  if (!c) redirect(back + "?error=" + encodeURI("Class not found"));
  if (!s) redirect(back + "?error=" + encodeURI("Subject not found"));

  const { data: w, error: we } = await supabase.from("worksheets").insert({
    student_id: null,
    subject_id: subjectId,
    topic_id: topics[0]?.id || null,
    kind: "weekly_test",
    title: `Test: ${c.name} — ${s.name} — ${date}`,
    worksheet_date: date,
    status: "draft",
    mode: "practice",
    difficulty: 2,
  }).select("id").single();

  if (we) redirect(back + "?error=" + encodeURI(we.message));

  const qList = [];
  let qNum = 1;
  topics.forEach((t) => {
    for (let i = 0; i < 3; i++) {
      qList.push({
        worksheet_id: w.id,
        position: qNum++,
        content: { type: "mcq", prompt: `[${t.name}] Question ${i + 1}?`, options: ["A", "B", "C"], answer: "A" },
        answer: "A",
      });
    }
  });

  await supabase.from("worksheet_questions").insert(qList);
  redirect(`/class-tests/results/${w.id}?print=true`);
}

export async function GET(req, ctx) {
  const testId = ctx.params?.id;
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, students(name), subjects(name)")
    .eq("id", testId)
    .single();
  const { data: qs } = await supabase.from("worksheet_questions")
    .select("*")
    .eq("worksheet_id", testId)
    .order("position");

  if (!w) return new Response("Test not found", { status: 404 });

  const questions = (qs || []).map((q) => q.content);
  let html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @page { size: A4; margin: 1cm; }
    body { font-family: system-ui, sans-serif; }
    h1 { text-align: center; color: #111; }
    .page { page-break-after: always; border: 1px solid #ccc; padding: 16px; }
  </style></head><body>`;
  html += `<h1>CHINMAY CLASSES</h1><h2>${w.title}</h2><p>Student: _________  Date: ${w.worksheet_date || ""}</p>`;
  questions.forEach((q, i) => {
    const prompt = q.prompt || JSON.stringify(q);
    html += `<p><b>Q${i + 1}.</b> ${prompt}</p>`;
  });
  return new Response(html + `</body></html>`, {
    headers: { "Content-Type": "text/html", "Cache-Control": "no-store" },
  });
}
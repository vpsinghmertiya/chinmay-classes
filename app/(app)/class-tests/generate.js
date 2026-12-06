"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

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

  // Create worksheet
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
  }).select("id,worksheet_date,subjects(name),students(name)").single();

  if (we) redirect(back + "?error=" + encodeURI("Failed to create test"));

  // Generate simple questions for each topic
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
  const { params } = ctx;
  const testId = params?.id;
  const { print } = await req.json?.() ?? {};

  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, students(name), subjects(name), topics(name)")
    .eq("id", testId)
    .single();
  const { data: qs } = await supabase.from("worksheet_questions")
    .select("*")
    .eq("worksheet_id", testId)
    .order("position");

  if (!w) return new Response("Test not found", { status: 404 });

  const questions = (qs || []).map((q) => q.content);
  const html = buildPdfHtml({ ...w, questions, subjectName: w.subjects?.name || "", topicName: w.topics?.name || "" });

  return new Response(html, {
    headers: { "Content-Type": "text/html", "Cache-Control": "no-store" },
  });
}

function buildPdfHtml(w) {
  const pages = Math.ceil(w.questions.length / 6);
  let html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @page { size: A4; margin: 1cm; }
    body { font-family: system-ui, sans-serif; }
    .page { page-break-after: always; border: 1px solid #ccc; padding: 16px; }
    h1 { text-align: center; color: #111; }
    h2 { color: #555; margin: 8px 0 12px; }
  </style></head><body>`;
  for (let i = 0; i < pages; i++) {
    const slice = w.questions.slice(i * 6, i * 6 + 6);
    html += `<div class="page">`;
    if (i === 0) {
      html += `<h1>CHINMAY CLASSES</h1><h2>${w.title}</h2><p>Student: _________  Date: ${w.worksheet_date || ""}</p>`;
    } else {
      html += `<h2>Page ${i + 1}</h2>`;
    }
    slice.forEach((q, idx) => {
      html += `<p><b>Q${i * 6 + idx + 1}.</b> ${q.prompt || JSON.stringify(q)}</p>`;
    });
    html += `</div>`;
  }
  return html + `</body></html>`;
}
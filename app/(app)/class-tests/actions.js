"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { askGemini, parseJson } from "@/lib/gemini";
import { buildPrompt, validateQuestions } from "@/lib/worksheet";
import { defaultCount, defaultMode, baseDifficulty } from "@/lib/worksheet";

export async function generateGroupTest(formData) {
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const topicsRaw = formData.getAll("topic_ids") || [];
  const count = Math.min(20, Math.max(5, Number(formData.get("count")) || 10));
  const date = String(formData.get("date") || "") || todayIST();
  const back = `/class-tests`;
  if (!classId || !topicsRaw.length) redirect(back + "?error=" + encodeURIComponent("Select class and at least one topic"));

  const [{ data: s }, { data: subjList }] = await Promise.all([
    supabase.from("classes").select("id,name").eq("id", classId).single(),
    supabase.from("subjects").select("*").order("name"),
  ]);
  if (!s) redirect(back + "?error=" + encodeURIComponent("Class not found"));
  // Use first subj for default; allow override via formData
  const subjectId = String(formData.get("subject_id") || subjList?.[0]?.id || "");
  if (!subjectId) redirect(back + "?error=" + encodeURIComponent("Select a subject"));
  const subject = subjList.find((sb) => sb.id === subjectId);
  const topicIds = topicsRaw.map(String);
  const [{ data: topics }, { data: bank }] = await Promise.all([
    supabase.from("topics").select("id,name,learning_objective").in("id", topicIds),
    supabase.from("question_bank").select("*").eq("approved", true).eq("topic_id", supabase.raw("IN", topicIds)),
  ]);
  const pool = (bank || []).filter((q) => q.content?.type);
  // If no approved bank questions, try AI
  if (!pool.length) {
    const topicObj = topics?.[0];
    const classData = { className: s.name, level: "Beginner", subjectName: subject?.name || "" };
    const ctx = {
      className: s.name, level: "Beginner", subjectName: subject?.name || "",
      subjectLanguage: subject?.language || "English", topicName: topicObj?.name || "",
      objective: topicObj?.learning_objective || "", mode: "practice", difficulty: 2, count,
      mastered: [], revision: [], teacherNote: "", previous: [],
    };
    const aiRes = await askGemini(buildPrompt(ctx), 30000);
    const parsed = parseJson(aiRes);
    const v = validateQuestions(parsed, { count, previousKeys: [] });
    if (v.errors.length || !v.questions.length) redirect(back + "?error=" + encodeURIComponent("AI failed: " + v.errors.join("; ")));
    // Create temp worksheet row
    const { data: w, error: we } = await supabase.from("worksheets").insert({
      student_id: null, subject_id: subjectId, topic_id: topicObj.id,
      kind: "weekly_test", title: `Group Test – ${s.name}`, worksheet_date: date,
      status: "assigned", mode: "practice", difficulty: 2,
    }).select("id").single();
    if (we) redirect(back + "?error=" + encodeURIComponent(we.message));
    await supabase.from("worksheet_questions").insert(v.questions.map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q })));
    redirect(`/class-tests/download/${w.id}`);
  }
  // Distribute questions across topics, max `count`
  const byTopic = {};
  pool.forEach((q) => { (byTopic[q.topic_id] ||= []).push(q); });
  Object.values(byTopic).forEach((arr) => arr.sort(() => 0.5 - Math.random()));
  const picked = [];
  let added = true;
  while (picked.length < count && added) {
    added = false;
    for (const arr of Object.values(byTopic)) {
      if (picked.length >= count) break;
      if (arr.length) { picked.push(arr.shift()); added = true; }
    }
  }
  if (!picked.length) redirect(back + "?error=" + encodeURIComponent("No approved questions found in any selected topic"));
  const { data: w, error: we } = await supabase.from("worksheets").insert({
    student_id: null, subject_id: subjectId, kind: "daily", title: `Group Test – ${s.name}`, worksheet_date: date,
    status: "assigned", mode: "practice", difficulty: 2,
  }).select("id").single();
  if (we) redirect(back + "?error=" + encodeURIComponent(we.message));
  await supabase.from("worksheet_questions").insert(picked.map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q.content, answer: q.answer })));
  redirect(`/class-tests/download/${w.id}`);
}

export async function downloadPdf(worksheetId) {
  const supabase = createClient();
  const { data: w } = await supabase.from("worksheets")
    .select("*, students(name), subjects(name), topics(name)")
    .eq("id", worksheetId).single();
  if (!w) return { error: "Worksheet not found" };
  const { data: qs } = await supabase.from("worksheet_questions").select("*").eq("worksheet_id", worksheetId).order("position");
  const questions = (qs || []).map((q) => q.content);
  // Build HTML for PDF server-side (browser renders and converts)
  const html = buildPdfHtml({ ...w, questions, subjectName: w.subjects?.name || "", topicName: w.topics?.name || "" });
  const blob = await htmlToPdfBlob(html);
  return { html: html, questions, w };
}

function buildPdfHtml(w) {
  const pages = Math.ceil(w.questions.length / 6);
  let html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @page { size: A4; margin: 1cm; }
    body { font-family: system-ui, sans-serif; }
    .page { page-break-after: always; border: 1px solid #ccc; padding: 16px; margin-bottom: 16px; }
    h1 { text-align: center; color: #111; }
    h2 { color: #555; margin: 8px 0 12px; }
    .question { margin: 10px 0; }
  </style></head><body>`;
  for (let i = 0; i < pages; i++) {
    const slice = w.questions.slice(i * 6, i * 6 + 6);
    html += `<div class="page">`;
    if (i === 0) {
      html += `<h1>CHINMAY CLASSES</h1><h2>${w.title}</h2><p>Student: _________  Class: ${w.id}  Date: ${w.worksheet_date || ""}</p>`;
    } else {
      html += `<h2>Page ${i + 1}</h2>`;
    }
    slice.forEach((q, idx) => {
      html += `<div class="question"><b>Q${i * 6 + idx + 1}.</b> ${q.prompt || JSON.stringify(q)}</div>`;
    });
    html += `</div>`;
  }
  return html + `</body></html>`;
}

async function htmlToPdfBlob(html) {
  // This function is a placeholder — real PDF generation happens client-side via WorksheetPdfTools
  return null;
}
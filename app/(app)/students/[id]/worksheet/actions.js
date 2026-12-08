"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { askGemini, parseJson } from "@/lib/gemini";
import { buildPrompt, validateQuestions, questionKey } from "@/lib/worksheet";
import { todayIST } from "@/lib/dates";

const MODES = ["new", "practice", "simple"];

async function generate(supabase, studentId, subjectId, f) {
  const [{ data: s }, { data: sub }, { data: topic }] = await Promise.all([
    supabase.from("students").select("id,name,learning_level,class_id,classes(name)").eq("id", studentId).single(),
    supabase.from("subjects").select("id,name,language").eq("id", subjectId).single(),
    supabase.from("topics").select("id,name,learning_objective").eq("id", f.topic_id).single(),
  ]);
  if (!s || !sub || !topic) throw new Error("Student, subject or topic not found.");

  // Earlier questions for this student on this topic
  const { data: ws } = await supabase.from("worksheets").select("id").eq("student_id", studentId).eq("topic_id", topic.id);
  let prevContent = [];
  if (ws?.length) {
    const { data: wq } = await supabase.from("worksheet_questions").select("content").in("worksheet_id", ws.map((w) => w.id)).limit(120);
    prevContent = (wq || []).map((x) => x.content);
  }
  const { data: prog } = await supabase.from("student_topic_progress").select("status,topics(name,subject_id,class_id)").eq("student_id", studentId);
  const mine = (prog || []).filter((p) => p.topics?.subject_id === subjectId && p.topics?.class_id === s.class_id);
  const ctx = {
    className: s.classes.name, level: s.learning_level, subjectName: sub.name, subjectLanguage: sub.language,
    topicName: topic.name, objective: topic.learning_objective, mode: f.mode, difficulty: f.difficulty, count: f.count,
    mastered: mine.filter((p) => p.status === "learned").map((p) => p.topics.name),
    revision: mine.filter((p) => p.status !== "learned").map((p) => p.topics.name).filter((n) => n !== topic.name),
    teacherNote: f.teacher_note,
    previous: prevContent.map((q) => [q.prompt, q.text, q.emoji].filter(Boolean).join(" ")),
  };
  const previousKeys = prevContent.map(questionKey);

  let result, lastErrors = [];
  const t0 = Date.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && Date.now() - t0 > 25000) break; // stay inside the 60s server limit
    const extra = lastErrors.length ? `\n\nYour previous answer had problems, fix them:\n${lastErrors.slice(0, 8).join("\n")}` : "";
    let parsed;
    try { parsed = parseJson(await askGemini(buildPrompt(ctx) + extra, attempt === 0 ? 45000 : 55000 - (Date.now() - t0))); }
    catch (e) { if (e instanceof SyntaxError) { lastErrors = ["Output was not valid JSON"]; continue; } throw e; }
    const v = validateQuestions(parsed, { count: f.count, previousKeys });
    if (!v.errors.length) { result = { questions: v.questions, note: typeof parsed.teaching_note === "string" ? parsed.teaching_note.trim() || null : null }; break; }
    lastErrors = v.errors;
  }
  if (!result) throw new Error("The AI could not produce valid questions. Please try again. " + lastErrors.slice(0, 2).join("; "));

  const title = f.mode === "new" ? "Daily Learning Worksheet" : "Revision Worksheet";
  const { data: w, error } = await supabase.from("worksheets").insert({
    student_id: studentId, subject_id: subjectId, topic_id: topic.id, kind: f.mode === "new" ? "daily" : "revision",
    title, worksheet_date: todayIST(), status: "draft", mode: f.mode, difficulty: f.difficulty,
    teaching_note: result.note, teacher_note: f.teacher_note || null,
  }).select("id").single();
  if (error) throw new Error(error.message);
  const { error: qe } = await supabase.from("worksheet_questions").insert(
    result.questions.map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q, answer: q.answer ?? q.pairs ?? null }))
  );
  if (qe) { await supabase.from("worksheets").delete().eq("id", w.id); throw new Error(qe.message); }
  return w.id;
}

export async function generateWorksheet(studentId, subjectId, formData) {
  const supabase = createClient();
  const f = {
    topic_id: String(formData.get("topic_id") || ""),
    mode: String(formData.get("mode") || "new"),
    difficulty: Math.min(5, Math.max(1, Number(formData.get("difficulty")) || 1)),
    count: Math.min(15, Math.max(5, Number(formData.get("count")) || 8)),
    teacher_note: String(formData.get("teacher_note") || "").trim().slice(0, 500),
  };
  const back = `/students/${studentId}/worksheet/${subjectId}`;
  if (!f.topic_id || !MODES.includes(f.mode)) redirect(back + "?error=" + encodeURIComponent("Choose a topic and mode"));
  let id, err;
  try { id = await generate(supabase, studentId, subjectId, f); } catch (e) { err = e.message; }
  if (err) redirect(back + "?error=" + encodeURIComponent(err));
  redirect(`/worksheets/${id}`);
}

"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { askGemini, parseJson } from "@/lib/gemini";
import { buildPrompt, validateQuestions } from "@/lib/worksheet";

// Generate ONE group test for a whole class: one worksheet (student_id null) holding
// questions for the topics the teacher ticked. Reuses approved question_bank questions
// when available; otherwise asks the AI once for the combined topic list.
export async function generateGroupTest(formData) {
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const subjectId = String(formData.get("subject_id") || "");
  const topicIds = [...new Set(formData.getAll("topic_ids").map(String))];
  const count = Math.min(20, Math.max(5, Number(formData.get("count")) || 10));
  const totalMarks = Math.max(1, Number(formData.get("total_marks")) || count);
  const date = String(formData.get("date") || "") || todayIST();
  const back = `/class-tests?class=${classId || ""}&subject=${subjectId}`;
  if (!classId || !subjectId) redirect(back + "&error=" + encodeURIComponent("Choose a class and subject"));
  if (!topicIds.length) redirect(back + "&error=" + encodeURIComponent("Tick at least one topic"));

  const { data: cls } = await supabase.from("classes").select("id,name").eq("id", classId).single();
  const { data: sub } = await supabase.from("subjects").select("id,name,language").eq("id", subjectId).single();
  if (!cls || !sub) redirect(back + "&error=" + encodeURIComponent("Class or subject not found"));

  const { data: topics } = await supabase.from("topics").select("id,name,learning_objective").in("id", topicIds);
  if (!topics?.length) redirect(back + "&error=" + encodeURIComponent("Topics not found"));

  // 1) Try the question bank first (free, instant, no AI needed)
  const { data: bank } = await supabase.from("question_bank").select("content,answer,topic_id").in("topic_id", topicIds).eq("approved", true).limit(300);
  const pool = (bank || []).filter((q) => q.content?.type);

  let questions = [];
  let teachingNote = null;

  if (pool.length) {
    // Round-robin across topics, easier questions first
    const byTopic = {};
    pool.forEach((q) => { (byTopic[q.topic_id] ||= []).push(q); });
    Object.values(byTopic).forEach((arr) => arr.sort((a, b) => (a.difficulty || 1) - (b.difficulty || 1)));
    let added = true;
    while (questions.length < count && added) {
      added = false;
      for (const arr of Object.values(byTopic)) {
        if (questions.length >= count) break;
        if (arr.length) { questions.push(arr.shift()); added = true; }
      }
    }
  }

  // 2) Bank empty or too thin -> AI for the combined topic list (one call, speed-optimised)
  if (questions.length < Math.max(3, Math.ceil(count * 0.7))) {
    const topicList = topics.map((t) => `${t.name}${t.learning_objective ? ` (${t.learning_objective})` : ""}`).join("; ");
    const ctx = {
      className: cls.name, level: "Beginner", subjectName: sub.name, subjectLanguage: sub.language,
      topicName: topicList, objective: "", mode: "practice", difficulty: 2, count,
      mastered: [], revision: [], teacherNote: "This is ONE shared class test covering ALL the listed topics together. Mix questions across topics.", previous: [],
    };
    let lastErr = [];
    for (let attempt = 0; attempt < 2 && questions.length < Math.max(3, Math.ceil(count * 0.7)); attempt++) {
      let parsed;
      // Ask for fewer questions per attempt so the AI answers well inside the server time limit
      const chunk = attempt === 0 ? Math.min(count, 8) : count;
      try { parsed = parseJson(await askGemini(buildPrompt({ ...ctx, count: chunk }), attempt === 0 ? 40000 : 50000)); }
      catch (e) { lastErr = [e.message]; continue; }
      const v = validateQuestions(parsed, { count: chunk, previousKeys: questions.map((q) => q.content).map((c) => c.prompt) });
      if (!v.errors.length) {
        questions = questions.concat(v.questions.map((q) => ({ content: q, answer: q.answer ?? null })));
        teachingNote = typeof parsed.teaching_note === "string" ? parsed.teaching_note.trim() || null : null;
      } else lastErr = v.errors;
    }
    if (questions.length < 3) redirect(back + "&error=" + encodeURIComponent("Could not create questions: " + (lastErr[0] || "try again")));
  }

  const title = `Class Test — ${cls.name} · ${sub.name}`;
  const { data: w, error: we } = await supabase.from("worksheets").insert({
    student_id: null, subject_id: subjectId, topic_id: topics[0].id,
    kind: "weekly_test", title, worksheet_date: date, status: "assigned",
    mode: "practice", difficulty: 2, teaching_note: teachingNote,
    total_marks: totalMarks,
  }).select("id").single();
  if (we) redirect(back + "&error=" + encodeURIComponent(we.message));

  const { error: qe } = await supabase.from("worksheet_questions").insert(
    questions.slice(0, count).map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q.content, answer: q.answer ?? q.content.answer ?? null }))
  );
  if (qe) { await supabase.from("worksheets").delete().eq("id", w.id); redirect(back + "&error=" + encodeURIComponent(qe.message)); }

  revalidatePath("/class-tests"); revalidatePath("/");
  redirect(`/class-tests/${w.id}?class=${classId}`);
}

// Create a manual/blank class test (no AI, blank template for hand-writing questions)
export async function createManualTest(formData) {
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const subjectId = String(formData.get("subject_id") || "");
  const count = Math.min(30, Math.max(1, Number(formData.get("count")) || 10));
  const totalMarks = Math.max(1, Number(formData.get("total_marks")) || 10);
  const date = String(formData.get("date") || "") || todayIST();
  const back = `/class-tests?class=${classId || ""}&subject=${subjectId}`;
  if (!classId || !subjectId) redirect(back + "&error=" + encodeURIComponent("Choose a class and subject"));

  const [{ data: cls }, { data: sub }] = await Promise.all([
    supabase.from("classes").select("id,name").eq("id", classId).single(),
    supabase.from("subjects").select("id,name").eq("id", subjectId).single(),
  ]);
  if (!cls || !sub) redirect(back + "&error=" + encodeURIComponent("Class or subject not found"));

  const title = `Manual Test — ${cls.name} · ${sub.name}`;
  const { data: w, error: we } = await supabase.from("worksheets").insert({
    student_id: null, subject_id: subjectId, topic_id: null,
    kind: "weekly_test", title, worksheet_date: date, status: "assigned",
    mode: "manual", difficulty: 1, total_marks: totalMarks,
  }).select("id").single();
  if (we) redirect(back + "&error=" + encodeURIComponent(we.message));

  // Create blank question rows (teacher fills in by hand)
  const blankQuestions = [];
  for (let i = 1; i <= count; i++) {
    blankQuestions.push({
      worksheet_id: w.id,
      position: i,
      content: { type: "write", prompt: `Q${i}. _______________________________________`, answer: "" },
      answer: "",
    });
  }
  const { error: qe } = await supabase.from("worksheet_questions").insert(
    blankQuestions.map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q.content, answer: q.answer }))
  );
  if (qe) {
    await supabase.from("worksheets").delete().eq("id", w.id);
    redirect(back + "&error=" + encodeURIComponent("Failed to create questions: " + qe.message));
  }

  revalidatePath("/class-tests"); revalidatePath("/");
  redirect(`/class-tests/${w.id}?class=${classId}`);
}

// Delete a group test and its worksheet (draft or assigned)
export async function deleteGroupTest(worksheetId) {
  const supabase = createClient();
  await supabase.from("worksheets").delete().eq("id", worksheetId).is("student_id", null);
  redirect("/class-tests");
}

// Quick marks entry: enter marks for all students in a class/subject in one screen.
// No worksheet, no questions — just marks per student.
// formData should have: class_id, subject_id, date, total_marks, and inputs m_{studentId}
export async function quickMarksEntry(worksheetId, formData) {
  const supabase = createClient();
  const classId = Number(formData.get("class_id"));
  const subjectId = String(formData.get("subject_id") || "");
  const totalMarks = Number(formData.get("total_marks") || "10");
  const date = String(formData.get("date") || "") || todayIST();

  const query = new URLSearchParams({
    classId: String(classId || ""),
    subjectId,
    totalMarks: String(totalMarks || 10),
    date,
  });
  const back = `/class-tests/quick?${query.toString()}`;

  if (!Number.isInteger(classId) || classId < 0 || !subjectId) {
    redirect(back + "&error=" + encodeURIComponent("Choose a valid class and subject"));
  }
  if (!Number.isInteger(totalMarks) || totalMarks <= 0 || totalMarks > 32767) {
    redirect(back + "&error=" + encodeURIComponent("Total marks must be a positive whole number"));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    redirect(back + "&error=" + encodeURIComponent("Choose a valid test date"));
  }

  const [{ data: cls }, { data: sub }] = await Promise.all([
    supabase.from("classes").select("id,name").eq("id", classId).single(),
    supabase.from("subjects").select("id,name").eq("id", subjectId).single(),
  ]);
  if (!cls || !sub) redirect(back + "&error=" + encodeURIComponent("Class or subject not found"));

  const { data: students, error: studentsError } = await supabase.from("students")
    .select("id,name").eq("class_id", classId).eq("active", true).order("name");
  if (studentsError) redirect(back + "&error=" + encodeURIComponent(studentsError.message));
  if (!students?.length) redirect(back + "&error=" + encodeURIComponent("No active students in this class"));

  const validatedMarks = [];
  const blankStudentIds = [];
  for (const student of students) {
    const raw = String(formData.get(`m_${student.id}`) ?? "").trim();
    if (raw === "") {
      blankStudentIds.push(student.id);
      continue;
    }
    const obtained = Number(raw);
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > totalMarks) {
      const keepWorksheet = worksheetId ? "&worksheetId=" + encodeURIComponent(worksheetId) : "";
      redirect(back + keepWorksheet + "&error=" + encodeURIComponent(`Marks for ${student.name} must be between 0 and ${totalMarks}`));
    }
    validatedMarks.push({ student_id: student.id, marks_obtained: obtained, marks_total: totalMarks });
  }

  let targetWorksheetId = worksheetId;
  if (targetWorksheetId) {
    const { data: worksheet, error: worksheetError } = await supabase.from("worksheets")
      .select("id,student_id,subject_id,worksheet_date,total_marks,mode,title")
      .eq("id", targetWorksheetId).maybeSingle();
    if (worksheetError || !worksheet || worksheet.student_id !== null || worksheet.subject_id !== subjectId || worksheet.worksheet_date !== date || Number(worksheet.total_marks) !== totalMarks || worksheet.mode !== "manual") {
      redirect(back + "&error=" + encodeURIComponent("Quick Marks record was not found or its details do not match. Please start a new entry."));
    }
  } else {
    const title = `Quick Marks — ${cls.name} · ${sub.name}`;
    const { data: worksheet, error: worksheetError } = await supabase.from("worksheets").insert({
      student_id: null,
      subject_id: subjectId,
      topic_id: null,
      kind: "weekly_test",
      title,
      worksheet_date: date,
      status: "assigned",
      mode: "manual",
      difficulty: 1,
      total_marks: totalMarks,
    }).select("id").single();
    if (worksheetError || !worksheet) {
      redirect(back + "&error=" + encodeURIComponent(worksheetError?.message || "Could not create Quick Marks record"));
    }
    targetWorksheetId = worksheet.id;
  }

  const rows = validatedMarks.map((row) => ({ ...row, worksheet_id: targetWorksheetId }));

  if (rows.length) {
    const { error: saveError } = await supabase.from("class_test_marks").upsert(rows, { onConflict: "worksheet_id,student_id" });
    if (saveError) redirect(back + "&worksheetId=" + encodeURIComponent(targetWorksheetId) + "&error=" + encodeURIComponent(saveError.message));
  }

  for (const studentId of blankStudentIds) {
    const { error: clearError } = await supabase.from("class_test_marks")
      .delete().eq("worksheet_id", targetWorksheetId).eq("student_id", studentId);
    if (clearError) redirect(back + "&worksheetId=" + encodeURIComponent(targetWorksheetId) + "&error=" + encodeURIComponent(clearError.message));
  }

  revalidatePath("/class-tests");
  revalidatePath("/class-tests/quick");
  revalidatePath("/");
  for (const student of students) revalidatePath(`/students/${student.id}/report`);

  redirect(back + "&worksheetId=" + encodeURIComponent(targetWorksheetId) + "&saved=1");
}

// Save marks for a group test: one number per student (obtained out of worksheet's total_marks).
// Upserts class_test_marks. An intentionally cleared field (empty string for a student who
// previously had marks) deletes the old record; untouched fields are left alone.
export async function saveGroupMarks(worksheetId, formData) {
  const supabase = createClient();
  const back = `/class-tests/${worksheetId}`;
  const { data: w } = await supabase.from("worksheets").select("id,subject_id,worksheet_date,title,total_marks").eq("id", worksheetId).single();
  if (!w) redirect(back + "?error=" + encodeURIComponent("Test not found"));

  const { data: qs } = await supabase.from("worksheet_questions").select("id").eq("worksheet_id", worksheetId);
  const questionCount = (qs || []).length;
  if (!questionCount) redirect(back + "?error=" + encodeURIComponent("Test has no questions"));

  // Use total_marks from worksheet (fallback to question count for backward compat)
  const total = w.total_marks || questionCount;

  // Load existing marks so we can distinguish "cleared" (had marks, now blank) from "untouched" (blank, never had marks).
  const { data: existing } = await supabase.from("class_test_marks").select("student_id,marks_obtained").eq("worksheet_id", worksheetId);
  const existingMarks = Object.fromEntries((existing || []).map((m) => [m.student_id, m.marks_obtained]));

  const upsertRows = [];
  const deleteIds = [];

  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("m_")) continue;
    const studentId = k.slice(2);
    const raw = String(v).trim();
    if (raw === "") {
      // Blank input. Only treat as intentional clear if the student already had a saved mark.
      if (existingMarks[studentId] !== undefined) deleteIds.push(studentId);
      continue;
    }
    const obtained = Number(raw);
    if (!(obtained >= 0) || obtained > total) redirect(back + "?error=" + encodeURIComponent(`Marks for a student must be between 0 and ${total}`));
    upsertRows.push({ student_id: studentId, obtained });
  }

  // Delete intentionally cleared marks (set to NULL by removing the row).
  for (const studentId of deleteIds) {
    await supabase.from("class_test_marks").delete().eq("worksheet_id", worksheetId).eq("student_id", studentId);
  }

  if (upsertRows.length) {
    const { error: ue } = await supabase.from("class_test_marks").upsert(
      upsertRows.map((r) => ({ worksheet_id: worksheetId, student_id: r.student_id, marks_obtained: r.obtained, marks_total: total })),
      { onConflict: "worksheet_id,student_id" }
    );
    if (ue) redirect(back + "?error=" + encodeURIComponent(ue.message));
  }

  revalidatePath(back);
  revalidatePath("/class-tests");
  revalidatePath("/");
  // Marks are shown in each student's academic report; invalidate every affected report.
  const affectedStudentIds = new Set([
    ...upsertRows.map((r) => r.student_id),
    ...deleteIds,
  ]);
  for (const studentId of affectedStudentIds) {
    revalidatePath(`/students/${studentId}/report`);
  }
  redirect(back + "?saved=1");
}

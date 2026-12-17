"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST, daysAgoIST } from "@/lib/dates";
import { weekStart } from "@/lib/report";

// Week (Mon..Sun) containing the given IST date.
function weekBounds(dateStr) {
  const start = weekStart(dateStr);
  const d = new Date(start + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 6);
  return { week_start: start, week_end: d.toISOString().slice(0, 10) };
}

// Generate a weekly assessment test: approved questions from the question bank,
// taken from the topics taught to this student in the last 7 days (fallback: any taught topic).
export async function generateWeeklyTest(formData) {
  const supabase = createClient();
  const studentId = String(formData.get("student_id") || "");
  const dateStr = String(formData.get("date") || "") || todayIST();
  const count = Math.min(20, Math.max(5, Number(formData.get("count")) || 10));
  const back = `/tests?date=${dateStr}`;
  if (!studentId) redirect(back + "&error=" + encodeURIComponent("Choose a student first"));

  const bounds = weekBounds(dateStr);
  const { data: s } = await supabase.from("students").select("id").eq("id", studentId).single();
  if (!s) redirect(back + "&error=" + encodeURIComponent("Student not found"));

  const { data: existing } = await supabase.from("weekly_tests").select("id").eq("student_id", studentId).eq("week_end", bounds.week_end).maybeSingle();
  if (existing) redirect(`/tests/${existing.id}/mark`);

  const since = daysAgoIST(6);
  const { data: recs } = await supabase.from("daily_learning_records")
    .select("topic_id").eq("student_id", studentId).gte("record_date", since);
  let topicIds = [...new Set((recs || []).map((r) => r.topic_id).filter(Boolean))];
  if (!topicIds.length) {
    const { data: older } = await supabase.from("daily_learning_records")
      .select("topic_id").eq("student_id", studentId).order("record_date", { ascending: false }).limit(100);
    topicIds = [...new Set((older || []).map((r) => r.topic_id).filter(Boolean))].slice(0, 10);
  }
  if (!topicIds.length) redirect(back + "&error=" + encodeURIComponent("No taught topics yet for this student. Record some learning first."));

  const { data: bank } = await supabase.from("question_bank")
    .select("id,content,answer,topic_id")
    .in("topic_id", topicIds).eq("approved", true).limit(300);
  const pool = (bank || []).filter((q) => q.content?.type);
  if (!pool.length) redirect(back + "&error=" + encodeURIComponent("No saved questions yet. Generate and approve worksheets first — their questions are reused here."));

  // Round-robin across topics so the test covers the week's subjects; easier questions first.
  const byTopic = {};
  pool.forEach((q) => { (byTopic[q.topic_id] ||= []).push(q); });
  Object.values(byTopic).forEach((arr) => arr.sort((a, b) => (a.difficulty || 1) - (b.difficulty || 1)));
  const picked = [];
  let added = true;
  while (picked.length < count && added) {
    added = false;
    for (const arr of Object.values(byTopic)) {
      if (picked.length >= count) break;
      if (arr.length) { picked.push(arr.shift()); added = true; }
    }
  }

  // Subject of each question's topic; worksheet anchor = subject of the first question.
  const { data: tps } = await supabase.from("topics").select("id,subject_id,name").in("id", [...new Set(picked.map((q) => q.topic_id))]);
  const topicById = Object.fromEntries((tps || []).map((t) => [t.id, t]));
  const first = topicById[picked[0].topic_id];

  const { data: w, error: we } = await supabase.from("worksheets").insert({
    student_id: studentId, subject_id: first.subject_id, topic_id: first.id,
    kind: "weekly_test", title: "Weekly Assessment Test",
    worksheet_date: dateStr, status: "assigned", mode: "practice", difficulty: 3,
  }).select("id").single();
  if (we) redirect(back + "&error=" + encodeURIComponent(we.message));
  const { error: qe } = await supabase.from("worksheet_questions").insert(
    picked.map((q, i) => ({ worksheet_id: w.id, position: i + 1, content: q.content, answer: q.answer ?? q.content.answer ?? null, question_bank_id: q.id }))
  );
  if (qe) { await supabase.from("worksheets").delete().eq("id", w.id); redirect(back + "&error=" + encodeURIComponent(qe.message)); }

  const { data: wt, error: wte } = await supabase.from("weekly_tests").insert({
    student_id: studentId, week_start: bounds.week_start, week_end: bounds.week_end,
    status: "generated", worksheet_id: w.id,
  }).select("id").single();
  if (wte) { await supabase.from("worksheets").delete().eq("id", w.id); redirect(back + "&error=" + encodeURIComponent(wte.message)); }

  revalidatePath("/tests"); revalidatePath(`/students/${studentId}`);
  redirect(`/tests/${wt.id}/mark`);
}

// Mark the test: one obtained-marks entry per subject present in the test.
export async function markWeeklyTest(weeklyTestId, formData) {
  const supabase = createClient();
  const { data: wt } = await supabase.from("weekly_tests").select("id,student_id").eq("id", weeklyTestId).single();
  if (!wt) redirect("/tests?error=" + encodeURIComponent("Test not found"));
  const back = `/tests/${weeklyTestId}/mark`;

  const { data: prev } = await supabase.from("test_results").select("id").eq("weekly_test_id", weeklyTestId);
  if (prev?.length) redirect(back + "?error=" + encodeURIComponent("This test is already marked. Clear the marks first to re-mark."));

  const subjectIds = [...new Set(String(formData.get("subject_ids") || "").split(",").filter(Boolean))];
  if (!subjectIds.length) redirect(back + "?error=" + encodeURIComponent("Nothing to mark"));
  const rows = [];
  for (const sid of subjectIds) {
    const total = Number(formData.get("total_" + sid));
    const obtained = Number(formData.get("obt_" + sid));
    if (!(total > 0)) continue; // subject left blank — not marked
    if (!(obtained >= 0) || obtained > total) redirect(back + "?error=" + encodeURIComponent("Marks must be between 0 and the total for every marked subject"));
    rows.push({ weekly_test_id: weeklyTestId, subject_id: sid, marks_obtained: obtained, marks_total: total });
  }
  if (!rows.length) redirect(back + "?error=" + encodeURIComponent("Enter obtained marks for at least one subject"));
  const { error } = await supabase.from("test_results").insert(rows);
  if (error) redirect(back + "?error=" + encodeURIComponent(error.message));
  await supabase.from("weekly_tests").update({ status: "marked" }).eq("id", weeklyTestId);
  revalidatePath("/tests"); revalidatePath(`/students/${wt.student_id}`); revalidatePath(`/students/${wt.student_id}/report`);
  redirect(back + "?saved=1");
}

// Remove marks so the test can be re-marked.
export async function clearMarks(weeklyTestId) {
  const supabase = createClient();
  const { data: wt } = await supabase.from("weekly_tests").select("student_id").eq("id", weeklyTestId).single();
  await supabase.from("test_results").delete().eq("weekly_test_id", weeklyTestId);
  await supabase.from("weekly_tests").update({ status: "generated" }).eq("id", weeklyTestId);
  revalidatePath("/tests"); revalidatePath(`/tests/${weeklyTestId}/mark`);
  redirect(`/tests/${weeklyTestId}/mark`);
}

export async function deleteWeeklyTest(weeklyTestId) {
  const supabase = createClient();
  const { data: wt } = await supabase.from("weekly_tests").select("student_id").eq("id", weeklyTestId).single();
  await supabase.from("weekly_tests").delete().eq("id", weeklyTestId);
  revalidatePath("/tests"); revalidatePath("/");
  redirect(wt ? `/tests?student=${wt.student_id}` : "/tests");
}

// Save weekly test marks: one row per subject in test_results.
// Also calculates rule-based verdict (NO AI).
// Form has inputs named obt_${subjectId} and total_${subjectId}
export async function saveWeeklyTestMarks(weeklyTestId, formData) {
  const supabase = createClient();
  const { data: wt } = await supabase.from("weekly_tests").select("id,student_id").eq("id", weeklyTestId).single();
  if (!wt) redirect("/tests?error=" + encodeURIComponent("Test not found"));
  const back = `/tests/${weeklyTestId}/mark`;

  // Derive subject IDs from input names (format: obt_${sid} and total_${sid})
  const subjectIds = [...new Set(
    [...formData.entries()]
      .filter(([k]) => k.startsWith("obt_"))
      .map(([k]) => k.replace("obt_", ""))
  )];
  const feedback = String(formData.get("feedback") || "").trim();

  // Save marks for each subject that has obtained + total entered
  const rows = [];
  for (const sid of subjectIds) {
    const obtained = Number(formData.get("obt_" + sid) || "0");
    const total = Number(formData.get("total_" + sid) || "0");
    if (total > 0) {
      rows.push({ weekly_test_id: weeklyTestId, subject_id: sid, marks_obtained: obtained, marks_total: total });
    }
  }

  // Upsert the marks (delete existing for these subjects, then insert)
  if (rows.length > 0) {
    const subjectIds = rows.map((r) => r.subject_id);
    // Delete existing marks for these subjects in this test
    const { error: delError } = await supabase.from("test_results")
      .delete()
      .eq("weekly_test_id", weeklyTestId)
      .in("subject_id", subjectIds);
    if (delError) redirect(back + "?error=" + encodeURIComponent(delError.message));

    // Insert new marks
    const { error: insError } = await supabase.from("test_results").insert(
      rows.map((r) => ({ weekly_test_id: r.weekly_test_id, subject_id: r.subject_id, marks_obtained: r.marks_obtained, marks_total: r.marks_total }))
    );
    if (insError) redirect(back + "?error=" + encodeURIComponent(insError.message));
  }

  // Generate rule-based verdict (NO AI)
  let verdict = "";
  const { data: results } = await supabase.from("test_results").select("subject_id,marks_obtained,marks_total").eq("weekly_test_id", weeklyTestId);

  // Calculate percentages per subject
  const subjectPcts = {};
  for (const r of (results || [])) {
    const pct = r.marks_total > 0 ? Math.round((100 * r.marks_obtained) / r.marks_total) : 0;
    const { data: subj } = await supabase.from("subjects").select("name").eq("id", r.subject_id).single();
    subjectPcts[subj?.name || r.subject_id] = pct;
  }

  // Rule-based verdict engine
  const totalSubjects = Object.keys(subjectPcts).length;
  const improved = Object.entries(subjectPcts).filter(([, p]) => p >= 75).length;
  const needsWork = Object.entries(subjectPcts).filter(([, p]) => p < 40).length;
  const stable = Object.entries(subjectPcts).filter(([, p]) => p >= 40 && p < 75).length;

  if (improved >= Math.ceil(totalSubjects / 2)) {
    verdict = "Great improvement across subjects this week — keep practicing similar problems";
  } else if (needsWork >= Math.ceil(totalSubjects / 2)) {
    verdict = "Focus needed — some subjects need extra practice and reinforcement";
  } else if (stable >= Math.ceil(totalSubjects / 2)) {
    verdict = "Good consistent progress across all subjects this week — maintain current effort";
  } else {
    verdict = "Mixed results this week — review which subjects need more attention";
  }

  revalidatePath("/tests"); revalidatePath(`/students/${wt.student_id}`);
  redirect(`/tests/${weeklyTestId}/mark?verdict=${encodeURIComponent(verdict)}&saved=1`);
}

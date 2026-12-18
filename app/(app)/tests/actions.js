"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { weekStart } from "@/lib/report";

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function weekBounds(dateStr) {
  const start = weekStart(dateStr);
  const end = new Date(start + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 6);
  return { week_start: start, week_end: end.toISOString().slice(0, 10) };
}

function fail(url, message) {
  redirect(url + (url.includes("?") ? "&" : "?") + "error=" + encodeURIComponent(message));
}

export async function generateWeeklyTest(formData) {
  const supabase = createClient();
  const studentId = String(formData.get("student_id") || "");
  const dateStr = String(formData.get("date") || todayIST());
  if (!studentId) fail("/tests", "Choose a student first.");
  if (!validDate(dateStr)) fail("/tests", "Choose a valid test week date.");

  const bounds = weekBounds(dateStr);
  const back = `/tests?student=${encodeURIComponent(studentId)}&date=${dateStr}`;

  const [{ data: student, error: studentError }, { data: learning, error: learningError }, { data: assigned, error: assignedError }] = await Promise.all([
    supabase.from("students").select("id").eq("id", studentId).eq("active", true).maybeSingle(),
    supabase.from("daily_learning_records").select("subject_id,topic_id")
      .eq("student_id", studentId).gte("record_date", bounds.week_start).lte("record_date", bounds.week_end),
    supabase.from("student_subjects").select("subject_id").eq("student_id", studentId),
  ]);

  if (studentError || !student) fail(back, "Student not found or inactive.");
  if (learningError || assignedError) fail(back, "Could not load subject suggestions. Please retry.");

  const allowedIds = new Set([
    ...(learning || []).map((r) => r.subject_id),
    ...(assigned || []).map((r) => r.subject_id),
  ].filter(Boolean));
  const selectedIds = [...new Set(formData.getAll("subject_ids").map(String).filter(Boolean))];
  if (!selectedIds.length) fail(back, "Select at least one subject for this weekly test.");
  if (selectedIds.some((id) => !allowedIds.has(id))) fail(back, "One or more selected subjects are not available for this student.");

  const { data: subjectRows, error: subjectsError } = await supabase.from("subjects")
    .select("id,name").in("id", selectedIds).order("name");
  if (subjectsError || !subjectRows || subjectRows.length !== selectedIds.length) {
    fail(back, "Could not verify the selected subjects.");
  }

  const snapshot = subjectRows.map((subject) => ({
    subject_id: subject.id,
    name: subject.name,
    max_marks: 100,
    source: (learning || []).some((r) => r.subject_id === subject.id) ? "daily_learning" : "student_subject",
    topic_count: new Set((learning || []).filter((r) => r.subject_id === subject.id && r.topic_id).map((r) => r.topic_id)).size,
  }));

  const { data: existing, error: existingError } = await supabase.from("weekly_tests")
    .select("id,subject_snapshot").eq("student_id", studentId).eq("week_end", bounds.week_end).maybeSingle();
  if (existingError) fail(back, "Could not check for an existing weekly test.");

  if (existing) {
    const existingSnapshot = Array.isArray(existing.subject_snapshot) ? existing.subject_snapshot : [];

    if (existingSnapshot.length > 0) {
      redirect(`/tests/${existing.id}/mark`);
    }

    const { data: savedRows, error: savedRowsError } = await supabase.from("test_results")
      .select("id").eq("weekly_test_id", existing.id).limit(1);

    if (savedRowsError) fail(back, "Could not verify existing marks. Please retry.");
    if (savedRows && savedRows.length > 0) {
      fail(back, "This older test has saved marks but no subject snapshot. Its records are protected and need manual review.");
    }

    const { error: snapshotError } = await supabase.from("weekly_tests")
      .update({ subject_snapshot: snapshot })
      .eq("id", existing.id);

    if (snapshotError) fail(back, "Could not initialize the existing test. Please retry.");

    revalidatePath("/tests");
    revalidatePath(`/tests/${existing.id}/mark`);
    revalidatePath(`/students/${studentId}/report`);
    redirect(`/tests/${existing.id}/mark`);
  }

  const { data: wt, error: insertError } = await supabase.from("weekly_tests").insert({
    student_id: studentId,
    week_start: bounds.week_start,
    week_end: bounds.week_end,
    status: "generated",
    worksheet_id: null,
    subject_snapshot: snapshot,
  }).select("id").single();

  if (insertError) {
    // A second submit can race the first; the database unique constraint remains authoritative.
    if (insertError.code === "23505") {
      const { data: raced } = await supabase.from("weekly_tests")
        .select("id").eq("student_id", studentId).eq("week_end", bounds.week_end).maybeSingle();
      if (raced) redirect(`/tests/${raced.id}/mark`);
    }
    fail(back, insertError.message || "Could not create the weekly test.");
  }

  revalidatePath("/tests");
  revalidatePath(`/students/${studentId}/report`);
  redirect(`/tests/${wt.id}/mark`);
}

function percentage(obtained, total) {
  return total > 0 ? (100 * obtained) / total : null;
}

function buildVerdict(currentResults, previousTests) {
  if (!currentResults.length) return "No marks entered yet. Enter at least one subject result to calculate performance.";
  const improvements = [];
  const declines = [];
  const focus = [];
  let comparableCount = 0;

  for (const current of currentResults) {
    const currentPct = percentage(current.marks_obtained, current.marks_total);
    if (currentPct === null) continue;
    if (currentPct < 40) focus.push(current.name);

    let previous = null;
    for (const test of previousTests || []) {
      previous = (test.test_results || []).find((r) => {
        if (r.subject_id !== current.subject_id) return false;
        const obtained = Number(r.marks_obtained);
        const total = Number(r.marks_total);
        return Number.isFinite(obtained) &&
          Number.isFinite(total) &&
          total > 0 &&
          obtained >= 0 &&
          obtained <= total;
      });
      if (previous) break;
    }

    if (!previous) continue;
    comparableCount++;
    const previousPct = percentage(Number(previous.marks_obtained), Number(previous.marks_total));
    const delta = currentPct - previousPct;
    if (delta >= 15) improvements.push(`${current.name} (+${Math.round(delta)} percentage points)`);
    else if (delta <= -5) declines.push(`${current.name} (${Math.round(delta)} percentage points)`);
  }

  const lines = [];
  if (improvements.length) lines.push("Improvement: " + improvements.join(", ") + ".");
  if (declines.length) lines.push("Decline: " + declines.join(", ") + ".");
  if (comparableCount > 0 && declines.length === 0) {
    lines.push("Consistent progress: all comparable subjects are stable or improving.");
  }
  if (focus.length) lines.push("Focus required: below 40% in " + focus.join(", ") + ".");
  if (comparableCount === 0) lines.push("Baseline established: no previous comparable subject result is available.");
  return lines.join(" ");
}

export async function saveWeeklyTestMarks(weeklyTestId, formData) {
  const supabase = createClient();
  const back = `/tests/${weeklyTestId}/mark`;
  const { data: wt, error: testError } = await supabase.from("weekly_tests")
    .select("id,student_id,week_end,subject_snapshot").eq("id", weeklyTestId).maybeSingle();
  if (testError || !wt) fail("/tests", "Weekly test not found.");

  const savedSubjects = Array.isArray(wt.subject_snapshot) ? wt.subject_snapshot : [];
  if (!savedSubjects.length) fail(back, "This older test has no saved subject list. Create a new weekly test for this week after selecting subjects.");

  const subjects = [];
  const results = [];
  const currentForVerdict = [];

  for (const subject of savedSubjects) {
    const sid = String(subject.subject_id || "");
    const rawTotal = String(formData.get("total_" + sid) ?? "").trim();
    const rawObtained = String(formData.get("obt_" + sid) ?? "").trim();
    const total = Number(rawTotal);

    if (!sid || !Number.isFinite(total) || total <= 0) {
      fail(back, `Enter a valid maximum mark greater than zero for ${subject.name || "each subject"}.`);
    }

    subjects.push({
      ...subject,
      subject_id: sid,
      name: String(subject.name || ""),
      max_marks: total,
    });

    // Blank obtained marks mean "not entered". They are deliberately omitted from results.
    if (rawObtained === "") continue;
    const obtained = Number(rawObtained);
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > total) {
      fail(back, `Marks for ${subject.name} must be between 0 and ${total}.`);
    }
    results.push({ subject_id: sid, marks_obtained: obtained });
    currentForVerdict.push({ subject_id: sid, name: subject.name, marks_obtained: obtained, marks_total: total });
  }

  const { data: previousTests, error: previousError } = await supabase.from("weekly_tests")
    .select("id,week_end,test_results(subject_id,marks_obtained,marks_total)")
    .eq("student_id", wt.student_id)
    .lt("week_end", wt.week_end)
    .order("week_end", { ascending: false })
    .limit(1000);
  if (previousError) fail(back, "Could not compare previous weekly results. Please retry.");

  const verdict = buildVerdict(currentForVerdict, previousTests || []);
  const feedback = String(formData.get("feedback") || "").trim();

  const { error: saveError } = await supabase.rpc("save_weekly_test_marks", {
    p_weekly_test_id: weeklyTestId,
    p_subjects: subjects,
    p_results: results,
    p_feedback: feedback,
    p_verdict: verdict,
  });
  if (saveError) fail(back, saveError.message || "Could not save weekly-test marks.");

  revalidatePath("/tests");
  revalidatePath(back);
  revalidatePath(`/students/${wt.student_id}`);
  revalidatePath(`/students/${wt.student_id}/report`);
  redirect(back + "?saved=1");
}

export async function deleteWeeklyTest(weeklyTestId) {
  const supabase = createClient();
  const { data: wt, error: readError } = await supabase.from("weekly_tests")
    .select("student_id").eq("id", weeklyTestId).maybeSingle();
  if (readError || !wt) redirect("/tests?error=" + encodeURIComponent("Weekly test not found."));
  const { error } = await supabase.from("weekly_tests").delete().eq("id", weeklyTestId);
  if (error) redirect(`/tests/${weeklyTestId}/mark?error=` + encodeURIComponent(error.message));
  revalidatePath("/tests");
  revalidatePath(`/students/${wt.student_id}/report`);
  redirect("/tests");
}

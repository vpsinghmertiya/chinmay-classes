import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { useState, useEffect } from "react";

// Simplified worksheet generation form
export default function WorksheetGenerator({ studentId, classId, subjectId, topicId }) {
  const supabase = createClient();
  const [difficulty, setDifficulty] = useState(3); // 1-5 scale
  const [questionCount, setQuestionCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [worksheet, setWorksheet] = useState(null);

  // Fetch available topics for the selected subject/class
  useEffect(() => {
    if (!topicId) {
      supabase.from("topics").select("id, name, sequence").eq("class_id", classId).in("subject_id", [subjectId] || []).order("sequence").then(({ data }) => {
        // Topic already provided via props
      });
    }
  }, [classId, subjectId, topicId]);

  const generateWorksheet = async () => {
    if (!studentId || !subjectId || !topicId) return;

    setLoading(true);
    setGenerated(false);
    setWorksheet(null);

    try {
      const { data, error } = await supabase.rpc('generate_worksheet', {
        p_student_id: studentId,
        p_subject_id: subjectId,
        p_topic_id: topicId,
        p_difficulty: difficulty,
        p_question_count: questionCount
      });

      if (error) throw error;

      setWorksheet(data);
      setGenerated(true);
    } catch (err) {
      console.error("Worksheet generation error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 'var(--space-4)' }}>
      <h1 className="page-title">Worksheet Generation</h1>

      {studentId && classId && (
        <div style={{ marginBottom: 'var(--space-4)' }}>
          <p className="text-muted">Student: {studentId ? "— Select student" : "—"}</p>
          <p className="text-muted">Class: {classId ? "—" : "— Select class"}</p>
          <p className="text-muted">Subject: {subjectId ? "—" : "— Select subject"}</p>
          <p className="text-muted">Topic: {topicId ? "—" : "— Select topic"}</p>
          <p className="text-muted">Date: {todayIST().toLocaleDateString()}</p>
        </div>
      )}

      {studentId && classId && subjectId && topicId && (
        <div style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>
          <h3>Generate Worksheet</h3>

          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
              <label htmlFor="difficulty" className="form-label">Difficulty</label>
              <select
                id="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value))}
                className="form-select"
                style={{ paddingTop: '10px', paddingBottom: '10px' }}
              >
                <option value="1">Easy</option>
                <option value="2">Medium</option>
                <option value="3">Advanced</option>
                <option value="4">Hard</option>
                <option value="5">Expert</option>
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
              <label htmlFor="questionCount" className="form-label">Number of Questions</label>
              <select
                id="questionCount"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="form-select"
                style={{ paddingTop: '10px', paddingBottom: '10px' }}
              >
                <option value="5">5 questions</option>
                <option value="10">10 questions</option>
                <option value="15">15 questions</option>
                <option value="20">20 questions</option>
                <option value="25">25 questions</option>
              </select>
            </div>
          </div>

          <button
            onClick={generateWorksheet}
            disabled={loading}
            className="btn btn--teal"
            style={{ width: '100%', paddingTop: '12px', paddingBottom: '12px', fontWeight: 500 }}
          >
            {loading ? "Generating..." : "Generate Worksheet"}
          </button>
        </div>
      )}

      {generated && worksheet && (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <h3>Worksheet Generated</h3>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            <span>
              <strong>Title:</strong> {worksheet.title || "Weekly Assessment"}
            </span>
            <span className="text-muted small">{worksheet.worksheet_date || todayIST().toLocaleDateString()}</span>
          </div>

          <p className="text-muted small">
            Questions: {worksheet.questions_total || questionCount} · Difficulty: {difficulty}/5 · Subject: {subjectId ? "—" : "—"}
          </p>

          <div style={{ marginTop: 'var(--space-3)' }}>
            <button
              onClick={() => window.open(worksheet.pdf_path, '_blank')}
              className="btn btn--primary"
              style={{ padding: '8px 16px', fontSize: '0.875rem' }}
            >
              Download Question Paper
            </button>
            <button
              onClick={() => window.open(worksheet.answer_key_path, '_blank')}
              className="btn btn--secondary"
              style={{ padding: '8px 16px', fontSize: '0.875rem', marginLeft: 'var(--space-2)' }}
            >
              Download Answer Key
            </button>
          </div>

          <p className="text-muted small" style={{ marginTop: 'var(--space-3)' }}>
            Save worksheet to student's academic history?<br />
            <button
              onClick={() => saveWorksheetToHistory(worksheet)}
              className="btn btn--teal"
              style={{ padding: '6px 12px', fontSize: '0.75rem', marginTop: 'var(--space-2)' }}
            >
              Save to History
            </button>
          </p>
        </div>
      )}

      {/* Quick selection area */}
      {(!studentId || !classId || !subjectId || !topicId) && (
        <div style={{ marginTop: 'var(--space-4)', textAlign: 'center', padding: 'var(--space-8)' }}>
          <p className="text-muted">
            Select student, class, subject, and topic to generate worksheet
          </p>
          <Link href="/students" className="btn btn--primary">Go to Students</Link>
        </div>
      )}
    </div>
  );
}

// Save worksheet to student's academic history
async function saveWorksheetToHistory(worksheet) {
  const supabase = createClient();

  try {
    const { error } = await supabase.from("worksheets").update({
      status: "checked",
      student_id: worksheet.student_id
    }).eq("id", worksheet.id);

    if (error) throw error;

    revalidatePath(`/students/${worksheet.studentId}`);
    alert("Worksheet saved to academic history");
  } catch (err) {
    console.error("Save error:", err);
    alert("Failed to save worksheet");
  }
}

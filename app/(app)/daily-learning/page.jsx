"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { todayIST, daysAgoIST } from "@/lib/dates";
import Link from "next/link";

// Helper to format date for display (IST)
const formatDateIST = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function DailyLearningContent() {
  const [supabase, setSupabase] = useState(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Route state
  const [classId, setClassId] = useState(searchParams.get("class") || "");
  const [selectedStudent, setSelectedStudent] = useState(searchParams.get("student") || null);
  const [selectedSubject, setSelectedSubject] = useState(searchParams.get("subject") || null);
  const [selectedTopic, setSelectedTopic] = useState(searchParams.get("topic") || null);
  const [plannedActivity, setPlannedActivity] = useState("");
  const [teacherRemarks, setTeacherRemarks] = useState("");
  const [newTopicName, setNewTopicName] = useState("");
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [editingRecordDate, setEditingRecordDate] = useState(null);
  const [filterClassId, setFilterClassId] = useState(searchParams.get("fclass") || "");
  const [filterStudentId, setFilterStudentId] = useState(searchParams.get("fstudent") || null);
  const [filterSubjectId, setFilterSubjectId] = useState(searchParams.get("fsubject") || null);

  // State: list of classes, students, subjects, topics, entries
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const [entries, setEntries] = useState([]);

  // Load all foundational data
  useEffect(() => {
    const client = createClient();
    setSupabase(client);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    loadFoundationalData();
  }, [supabase]);

  async function loadFoundationalData() {
    // Load classes
    const { data: cls, error: clsError } = await supabase.from("classes").select("*").order("sort_order");
    if (clsError) console.error("Classes error:", clsError);
    setClasses(cls || []);

    // Load subjects
    const { data: subs, error: subError } = await supabase.from("subjects").select("*").order("name");
    if (subError) console.error("Subjects error:", subError);
    setSubjects(subs || []);

    // Load students filtered by class
    const classNum = classId ? Number(classId) : null;
    let studentQuery = supabase.from("students").select("*, classes(name)").eq("active", true).order("name");
    if (classNum !== null) {
      studentQuery = studentQuery.eq("class_id", classNum);
    }
    const { data: studs, error: studError } = await studentQuery;
    if (studError) console.error("Students error:", studError);
    setStudents(studs || []);

    // Load entries with filters
    await loadEntries();

    // Set initial selections using freshly loaded student data
    if (classId && !selectedStudent) {
      const firstStudent = (studs || []).find((s) => s.id);
      if (firstStudent) {
        setSelectedStudent(firstStudent.id);
      }
    }
  }

  // Load entries based on current filters
  async function loadEntries(classFilter = filterClassId, studentFilter = filterStudentId, subjectFilter = filterSubjectId) {
    let query = supabase.from("daily_learning_records").select(`
      *,
      students!inner(name,class_id,classes(name)),
      subjects(name),
      topics!daily_learning_records_topic_id_fkey(name)
    `);

    // Apply class filter (from filter, not route - to allow switching without changing form state)
    if (classFilter !== "") {
      query = query.eq("students.class_id", Number(classFilter));
    }
    if (studentFilter) {
      query = query.eq("student_id", studentFilter);
    }
    if (subjectFilter) {
      query = query.eq("subject_id", subjectFilter);
    }

    const { data: records, error } = await query
      .order("record_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("ENTRIES DATABASE ERROR:", JSON.stringify({
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
      }, null, 2));
    } else {
      console.log("ENTRIES LOAD RESULT:", records?.length || 0, "records");
    }
    setEntries(records || []);
  }

  // When class changes in the form
  const handleClassChange = async (e) => {
    const newClassId = e.target.value;
    setClassId(newClassId);
    // Reset student, subject, topic when class changes
    setSelectedStudent(null);
    setSelectedSubject(null);
    setSelectedTopic(null);
    setPlannedActivity("");
    setTeacherRemarks("");
    setTopics([]);
    // Update URL but keep form state for students/subjects
    const params = new URLSearchParams();
    params.set("class", newClassId);
    if (filterStudentId) params.set("fstudent", filterStudentId);
    if (filterSubjectId) params.set("fsubject", filterSubjectId);
    if (selectedStudent) params.set("student", selectedStudent);
    if (selectedSubject) params.set("subject", selectedSubject);
    if (selectedTopic) params.set("topic", selectedTopic);
    router.push(`?${params.toString()}`);
  };

  // When student changes in the form
  const handleStudentChange = async (e) => {
    const newStudentId = e.target.value;
    setSelectedStudent(newStudentId);
    // Load subjects for this student's class
    const { data: student } = await supabase.from("students").select("class_id").eq("id", newStudentId).single();
    if (student) {
      const { data: subs } = await supabase
        .from("student_subjects")
        .select("subjects(*)")
        .eq("student_id", newStudentId);
      const subjectIds = (subs || []).map((s) => s.subjects.id);
      setSelectedSubject(subjectIds.length > 0 ? subjectIds[0] : null);
    } else {
      setSelectedSubject(null);
    }
    // Load topics for class + subject
    loadTopicsForStudent(newStudentId);
    // Reload entries
    await loadEntries();
  };

  async function loadTopicsForStudent(studentId) {
    const { data: student } = await supabase.from("students").select("class_id").eq("id", studentId).single();
    if (!student) {
      setTopics([]);
      setSelectedTopic(null);
      return;
    }

    let query = supabase.from("topics").select("*").eq("class_id", student.class_id);

    if (selectedSubject) {
      query = query.eq("subject_id", selectedSubject);
    }

    const { data: topicsData, error } = await query.order("sequence");
    if (error) console.error("Topics error:", error);
    setTopics(topicsData || []);
    setSelectedTopic(topicsData.length > 0 ? topicsData[0].id : null);
  }

  // When subject changes in the form
  const handleSubjectChange = async (e) => {
    const newSubjectId = e.target.value;
    setSelectedSubject(newSubjectId);
    // Load topics for this class+subject
    const { data: student } = await supabase.from("students").select("class_id").eq("id", selectedStudent).single();
    if (student) {
      let query = supabase.from("topics").select("*").eq("class_id", student.class_id).eq("subject_id", newSubjectId);
      const { data: topicsData, error } = await query.order("sequence");
      if (error) console.error("Subject topics error:", error);
      setTopics(topicsData || []);
      setSelectedTopic(topicsData.length > 0 ? topicsData[0].id : null);
    } else {
      setTopics([]);
      setSelectedTopic(null);
    }
    await loadEntries();
  };

  // Save a new record or update an existing record
  const handleSave = async (e) => {
    e.preventDefault();

    if (!supabase) {
      alert("Database connection is not ready. Please try again.");
      return;
    }

    if (!selectedStudent || !selectedSubject || !selectedTopic || !plannedActivity.trim()) {
      alert("Please select Student, Subject, Topic and enter the planned learning activity.");
      return;
    }

    const recordDate = editingRecordId
      ? editingRecordDate
      : formatDateIST(new Date());

    // Prevent duplicate student/topic/date records.
    // Exclude the record currently being edited.
    const duplicate = entries.find(
      (entry) =>
        entry.id !== editingRecordId &&
        entry.student_id === selectedStudent &&
        entry.topic_id === selectedTopic &&
        String(entry.record_date).slice(0, 10) === recordDate
    );

    if (duplicate) {
      alert("A learning record already exists for this student, topic and date. Please edit that record instead.");
      return;
    }

    const recordData = {
      student_id: selectedStudent,
      subject_id: selectedSubject,
      topic_id: selectedTopic,
      planned_activity: plannedActivity.trim(),
      teacher_assessment: teacherRemarks.trim() || null,
    };

    let error;

    if (editingRecordId) {
      // Update only editable fields. Preserve date, status and question counts.
      ({ error } = await supabase
        .from("daily_learning_records")
        .update(recordData)
        .eq("id", editingRecordId));
    } else {
      ({ error } = await supabase
        .from("daily_learning_records")
        .insert({
          ...recordData,
          record_date: recordDate,
          status: "assigned",
          questions_completed: 0,
          questions_total: 0,
          next_topic_id: selectedTopic,
        }));
    }

    if (error) {
      console.error("Daily Learning save error:", error);
      alert("Error saving record: " + error.message);
      return;
    }

    const wasEditing = Boolean(editingRecordId);

    setEditingRecordId(null);
    setEditingRecordDate(null);
    setPlannedActivity("");
    setTeacherRemarks("");

    if (topics.length > 0) {
      setSelectedTopic(topics[0].id);
    } else {
      setSelectedTopic(null);
    }

    alert(wasEditing ? "Record updated successfully!" : "Record saved successfully!");

    await loadEntries();
  };

  // Load an existing record into the form for editing
  const handleEditEntry = (entry) => {
    setEditingRecordId(entry.id);
    setEditingRecordDate(String(entry.record_date).slice(0, 10));
    setSelectedStudent(entry.student_id);
    setSelectedSubject(entry.subject_id);
    setSelectedTopic(entry.topic_id);
    setPlannedActivity(entry.planned_activity || "");
    setTeacherRemarks(entry.teacher_assessment || "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Cancel editing and return to a blank new-entry form
  const handleCancelEdit = () => {
    setEditingRecordId(null);
    setEditingRecordDate(null);
    setPlannedActivity("");
    setTeacherRemarks("");
    setSelectedStudent(null);
    setSelectedSubject(null);
    setSelectedTopic(null);
  };
  // Delete an entry
  const handleDelete = async (e, recordId) => {
    e.preventDefault();

    if (!window.confirm("Are you sure you want to delete this daily learning record?")) return;

    const { error } = await supabase.from("daily_learning_records").delete().eq("id", recordId);

    if (error) {
      alert("Error deleting record: " + error.message);
      return;
    }

    alert("Record deleted successfully!");
    await loadEntries();
  };

  // Add new topic from the form
  const handleAddTopic = async (e) => {
    e.preventDefault();

    const topicName = newTopicName.trim();

    if (!topicName) {
      alert("Please enter a topic name");
      return;
    }

    const classIdNum = classId ? Number(classId) : 0;
    const subjectIdNum = selectedSubject || null;

    if (!classIdNum || !subjectIdNum) {
      alert("Please select a class and subject first");
      return;
    }

    const { data: existing, error: checkError } = await supabase
      .from("topics")
      .select("id")
      .eq("class_id", classIdNum)
      .eq("subject_id", subjectIdNum)
      .ilike("name", topicName)
      .maybeSingle();

    if (checkError) {
      alert("Could not check existing topics: " + checkError.message);
      return;
    }

    if (existing) {
      alert("A topic with that name already exists for this class and subject.");
      return;
    }

    const { data: insertedTopic, error } = await supabase
      .from("topics")
      .insert({
        class_id: classIdNum,
        subject_id: subjectIdNum,
        name: topicName,
        learning_objective: "",
        sequence: 999,
      })
      .select()
      .single();

    if (error) {
      alert("Error adding topic: " + error.message);
      return;
    }

    setNewTopicName("");
    if (insertedTopic?.id) {
      setSelectedTopic(String(insertedTopic.id));
    }

    if (selectedStudent) {
      await loadTopicsForStudent(selectedStudent);
    }

    alert("New topic added successfully!");
  };
  // Load only students belonging to the selected class
  useEffect(() => {
    if (!supabase) return;

    let cancelled = false;

    async function loadClassStudents() {
      setStudents([]);

      const classNum = classId ? Number(classId) : null;

      let query = supabase
        .from("students")
        .select("*, classes(name)")
        .eq("active", true)
        .order("name");

      if (classNum !== null && Number.isFinite(classNum)) {
        query = query.eq("class_id", classNum);
      }

      const { data, error } = await query;

      if (cancelled) return;

      if (error) {
        console.error("Class students loading error:", error);
        setStudents([]);
        return;
      }

      const classStudents = data || [];
      setStudents(classStudents);

      if (
        !selectedStudent ||
        !classStudents.some((s) => String(s.id) === String(selectedStudent))
      ) {
        setSelectedStudent(classStudents.length > 0 ? classStudents[0].id : null);
      }
    }

    loadClassStudents();

    return () => {
      cancelled = true;
    };
  }, [supabase, classId]);
// Load topics when student or subject changes
  useEffect(() => {
    if (selectedStudent) {
      loadTopicsForStudent(selectedStudent);
    }
  }, [selectedStudent, selectedSubject]);

  // Extract classId for the add topic function (avoid shadowing)
  const ClassId = classId;

  return (
    <div style={{ padding: 'var(--space-4)' }}>
      <h1 className="page-title">Daily Learning Entry</h1>

      {/* Form Section */}
      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Record Daily Learning</h2>
        </div>

        <form onSubmit={handleSave} style={{ maxWidth: '800px', margin: '0 auto' }}>
          <input type="hidden" name="class" value={classId} />

          {/* Class Selection */}
          <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
              <label htmlFor="class" className="form-label">Class</label>
              <select
                id="class"
                name="class"
                onChange={handleClassChange}
                defaultValue={classId}
                className="form-select"
                style={{ paddingTop: '14px', paddingBottom: '14px' }}
              >
                <option value="">Select a class</option>
                {classes.map((c) => (
                  <option key={c.id} value={String(c.id)}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Student Selection */}
          <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
              <label htmlFor="student" className="form-label">Student</label>
              <select
                id="student"
                name="student"
                onChange={handleStudentChange}
                disabled={classId === ""}
                className="form-select"
                style={{ paddingTop: '14px', paddingBottom: '14px' }}
              >
                <option value="">Select a student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} {s.classes?.name || ""}</option>
                ))}
              </select>
            </div>
            {classId !== "" && (
              <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
                <label>+ Add New Student</label>
                <input
                  type="text"
                  placeholder="New student..."
                  style={{ padding: '10px', width: '100%' }}
                />
              </div>
            )}
          </div>

          {/* Subject Selection */}
          <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
              <label htmlFor="subject" className="form-label">Subject</label>
              <select
                id="subject"
                name="subject"
                onChange={handleSubjectChange}
                disabled={selectedStudent === null}
                className="form-select"
                style={{ paddingTop: '14px', paddingBottom: '14px' }}
              >
                <option value="">Select a subject</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>{sub.name}</option>
                ))}
              </select>
            </div>
            {selectedStudent && (
              <div className="form-group" style={{ minWidth: 160, marginBottom: 0 }}>
                <label>+ Add New Subject</label>
                <input type="text" placeholder="New subject..." style={{ padding: '10px', width: '100%' }} />
              </div>
            )}
          </div>

          {/* Topic Selection */}
          <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
              <label htmlFor="topic" className="form-label">Topic</label>
              <select
                id="topic"
                name="topic"
                onChange={(e) => setSelectedTopic(e.target.value)}
                disabled={selectedSubject === null}
                className="form-select"
                style={{ paddingTop: '14px', paddingBottom: '14px' }}
              >
                <option value="">Select a topic</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.sequence}. {t.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ minWidth: 200, marginBottom: 0 }}>
              <label htmlFor="newTopicName">New topic name</label>
              <input
                id="newTopicName"
                type="text"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="Enter topic name..."
                style={{ padding: '10px', width: '100%' }}
              />
              <button
                type="button"
                onClick={handleAddTopic}
                disabled={!newTopicName.trim() || !selectedSubject}
                className="btn btn--secondary btn--sm"
                style={{ padding: '8px 12px', fontSize: '0.875rem', marginTop: '8px' }}
              >
                Add New Topic
              </button>
            </div>
          </div>

          {/* Planned Learning Activity */}
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="activity" className="form-label">Planned learning activity</label>
            <textarea
              id="activity"
              name="activity"
              rows={3}
              value={plannedActivity}
              onChange={(e) => setPlannedActivity(e.target.value)}
              placeholder="What does the student plan to study?"
              className="form-input"
              style={{ paddingTop: '14px', paddingBottom: '14px', width: '100%' }}
              required
            />
          </div>

          {/* Teacher Remarks (Optional) */}
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label htmlFor="remarks" className="form-label">Teacher remarks (optional)</label>
            <textarea
              id="remarks"
              name="remarks"
              rows={2}
              value={teacherRemarks}
              onChange={(e) => setTeacherRemarks(e.target.value)}
              placeholder="e.g. Confuses b and d"
              className="form-input"
              style={{ paddingTop: '14px', paddingBottom: '14px', width: '100%' }}
            />
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
            <button type="submit" className="btn btn--teal btn--full" style={{ flex: 1, maxWidth: 200 }}>
              {editingRecordId ? "Update Record" : "Save & Prepare Next"}
            </button>
            {editingRecordId ? (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="btn btn--outline"
                style={{ flex: 1, maxWidth: 200 }}
              >
                Cancel Edit
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="btn btn--outline"
                style={{ flex: 1, maxWidth: 200 }}
              >
                Clear Form
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Display Saved Records Section */}
      <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="card-header">
          <h2 className="card-title">Today's Entries</h2>
        </div>

        {/* Filters for displaying records */}
        <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
          <div className="form-group" style={{ minWidth: 150, marginBottom: 0 }}>
            <label>Class</label>
            <select
              value={filterClassId}
              onChange={async (e) => {
                const nextClassId = e.target.value;
                setFilterClassId(nextClassId);
                setFilterStudentId(null);
                setFilterSubjectId(null);
                await loadEntries(nextClassId, null, null);
              }}
              className="form-select"
              style={{ padding: '8px 12px', fontSize: '0.875rem' }}
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.name}</option>
              ))}
            </select>
          </div>
          {filterClassId !== "" && (
            <div className="form-group" style={{ minWidth: 150, marginBottom: 0 }}>
              <label>Student</label>
              <select
                value={filterStudentId || ""}
                onChange={async (e) => {
                  const nextStudentId = e.target.value || null;
                  setFilterStudentId(nextStudentId);
                  await loadEntries(filterClassId, nextStudentId, filterSubjectId);
                }}
                className="form-select"
                style={{ padding: '8px 12px', fontSize: '0.875rem' }}
              >
                <option value="">All students</option>
                {students.filter((s) => filterClassId === "" || s.class_id == Number(filterClassId)).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          {filterClassId !== "" && (
            <div className="form-group" style={{ minWidth: 150, marginBottom: 0 }}>
              <label>Subject</label>
              <select
                value={filterSubjectId || ""}
                onChange={async (e) => {
                  const nextSubjectId = e.target.value || null;
                  setFilterSubjectId(nextSubjectId);
                  await loadEntries(filterClassId, filterStudentId, nextSubjectId);
                }}
                className="form-select"
                style={{ padding: '8px 12px', fontSize: '0.875rem' }}
              >
                <option value="">All subjects</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>{sub.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Records List */}
        {entries.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-4)', color: 'var(--text-secondary)' }}>
            No entries yet. Use the form above to record daily learning.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {(entries || []).map((entry) => {
              const studentName = entry.students?.name || "Unknown student";
        const className = entry.students?.classes?.name || "—";
              const subjectName = entry.subjects?.name || "Unknown subject";
              const topicName = entry.topics?.name || "â€”";
              const recordDate = entry.record_date ? new Date(entry.record_date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "â€”";

              return (
                <div
                  key={entry.id}
                  style={{
                    padding: 'var(--space-3)',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--surface-hover)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 'var(--space-3)',
                    flexDirection: 'column',
                    minWidth: '0',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-1)' }}>
                      <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{recordDate}</span>
                      <span>{topicName}</span>
                      <span style={{ fontSize: '0.75rem', marginLeft: 'var(--space-2)' }}>{studentName}</span><span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Class: {className}</span>
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                      {entry.planned_activity && (
                        <span>Planned: {entry.planned_activity}</span>
                      )}
                      {entry.teacher_assessment && (
                        <span>Teacher remarks: {entry.teacher_assessment}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end', gap: 'var(--space-2)' }}>
                    {/* Edit button - open in a model or navigate to edit */}
                    <form
                      style={{ display: 'inline' }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleEditEntry(entry);
                      }}
                    >
                      <button
                        type="submit"
                        style={{
                          padding: 'var(--space-1) var(--space-2)',
                          fontSize: '0.75rem',
                          color: 'var(--primary)',
                        }}
                        aria-label="Edit record"
                      >
                        Edit
                      </button>
                    </form>

                    {/* Delete button */}
                    <form
                      style={{ display: 'inline' }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleDelete(e, entry.id);
                      }}
                    >
                      <button
                        type="submit"
                        style={{
                          padding: 'var(--space-1) var(--space-2)',
                          fontSize: '0.75rem',
                          color: 'var(--danger)',
                        }}
                        aria-label="Delete record"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          <line x1="10" y1="11" x2="10" y2="17" />
                          <line x1="14" y1="11" x2="14" y2="17" />
                        </svg>
                        Delete
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DailyLearning() {
  return (
    <Suspense fallback={<div style={{ padding: "24px" }}>Loading Daily Learning...</div>}>
      <DailyLearningContent />
    </Suspense>
  );
}











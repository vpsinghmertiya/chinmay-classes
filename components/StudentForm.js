const LEVELS = ["Beginner", "Developing", "Proficient", "Advanced"];
export default function StudentForm({ action, classes, subjects, student, selectedSubjects = [], schoolName = "", submitLabel }) {
  const defaultSubjects = student ? selectedSubjects : subjects.filter((s) => ["English", "Mathematics", "Mental Ability", "Hindi", "Science", "Social Science", "Sanskrit"].includes(s.name)).map((s) => s.id);
  return (
    <form action={action}>
      <label>Student name</label>
      <input name="name" required defaultValue={student?.name || ""} />
      <div className="row">
        <div><label>Class</label>
          <select name="class_id" required defaultValue={student?.class_id ?? ""}>
            <option value="" disabled>Select class</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div><label>Learning level</label>
          <select name="learning_level" defaultValue={student?.learning_level || "Beginner"}>
            {LEVELS.map((l) => <option key={l}>{l}</option>)}
          </select></div>
      </div>
      <label>School name</label>
      <input name="school" defaultValue={schoolName} />
      <label>Monthly fee (₹)</label>
      <input name="monthly_fee" type="number" min="0" step="any" defaultValue={student?.monthly_fee ?? 0} />
      <label>Joining date</label>
      <input name="joining_date" type="date" defaultValue={student?.joining_date || new Date().toISOString().slice(0, 10)} />
      <label>Subjects</label>
      <div className="checks">
        {subjects.map((s) => (
          <label key={s.id}><input type="checkbox" name="subjects" value={s.id} defaultChecked={defaultSubjects.includes(s.id)} /> {s.name}</label>
        ))}
      </div>
      <label>Teacher's notes</label>
      <textarea name="notes" rows={3} defaultValue={student?.notes || ""} />
      <div style={{ marginTop: 16 }}><button className="btn">{submitLabel}</button></div>
    </form>
  );
}

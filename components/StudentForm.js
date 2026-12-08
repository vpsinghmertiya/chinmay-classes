const LEVELS = ["Beginner", "Developing", "Proficient", "Advanced"];

export default function StudentForm({ action, classes, subjects, student, selectedSubjects = [], schoolName = "", submitLabel }) {
  const defaultSubjects = student ? selectedSubjects : subjects.filter((s) => ["English", "Mathematics", "Mental Ability", "Hindi", "Science", "Social Science", "Sanskrit"].includes(s.name)).map((s) => s.id);

  return (
    <form action={action}>
      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label htmlFor="name" className="form-label">Student name</label>
        <input name="name" id="name" required defaultValue={student?.name || ""} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
      </div>

      <div className="form-row" style={{ marginBottom: 'var(--space-5)', gap: 'var(--space-4)' }}>
        <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
          <label htmlFor="class_id" className="form-label">Class</label>
          <select id="class_id" name="class_id" required defaultValue={student?.class_id ?? ""} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
            <option value="" disabled>Select class</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
          <label htmlFor="learning_level" className="form-label">Learning level</label>
          <select id="learning_level" name="learning_level" defaultValue={student?.learning_level || "Beginner"} className="form-select" style={{ paddingTop: '14px', paddingBottom: '14px' }}>
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label htmlFor="school" className="form-label">School name</label>
        <input name="school" id="school" defaultValue={schoolName} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
      </div>

      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label htmlFor="monthly_fee" className="form-label">Monthly fee (₹)</label>
        <input name="monthly_fee" id="monthly_fee" type="number" min="0" step="any" defaultValue={student?.monthly_fee ?? 0} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
      </div>

      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label htmlFor="joining_date" className="form-label">Joining date</label>
        <input name="joining_date" id="joining_date" type="date" defaultValue={student?.joining_date || new Date().toISOString().slice(0, 10)} className="form-input" style={{ paddingTop: '14px', paddingBottom: '14px' }} />
      </div>

      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label className="form-label">Subjects</label>
        <div className="checkbox-group" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)', paddingTop: 'var(--space-2)' }}>
          {subjects.map((s) => (
            <label key={s.id} className="checkbox-label">
              <input type="checkbox" name="subjects" value={s.id} defaultChecked={defaultSubjects.includes(s.id)} className="form-checkbox" />
              <span>{s.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
        <label htmlFor="notes" className="form-label">Teacher's notes</label>
        <textarea name="notes" id="notes" rows={3} defaultValue={student?.notes || ""} className="form-textarea" />
      </div>

      <button type="submit" className="btn btn--primary btn--lg btn--full">{submitLabel}</button>
    </form>
  );
}
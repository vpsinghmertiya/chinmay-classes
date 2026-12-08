import { recordLearning, deleteRecord } from "@/app/(app)/students/[id]/learning-actions";
import { STATUS_LABEL, STATUS_COLOR, recommend } from "@/lib/progression";

const Pill = ({ status }) => (
  <span className="tag" style={{ background: "#0000", border: `1px solid ${STATUS_COLOR[status]}`, color: STATUS_COLOR[status] }}>{STATUS_LABEL[status]}</span>
);

import Link from "next/link";
export default function SubjectCard({ studentId, subject, topics, progress, records, today, lastWorksheet }) {
  const tname = (id) => topics.find((t) => t.id === id)?.name || "—";
  const last = records[0];
  const rec = recommend(topics, progress, last);
  const six = records.filter((r) => r.record_date >= today.sixAgo);
  return (
    <div className="card">
      <h2>{subject.name}</h2>
      {topics.length === 0 ? (
        <p className="muted">No topics for this class yet. Add them on the Topics page.</p>
      ) : (
        <>
          <p className="muted" style={{ margin: "0 0 4px" }}>
            Last taught: <b style={{ color: "var(--ink)" }}>{last ? tname(last.topic_id) : "Nothing yet"}</b>
            {last && <> · <Pill status={last.status} /></>}
          </p>
          {last?.teacher_assessment && <p className="muted" style={{ margin: "0 0 4px" }}>Note: {last.teacher_assessment}</p>}
          <p style={{ margin: "0 0 8px" }}>Recommended next: <b>{rec?.name}</b></p>

          <p className="muted" style={{ margin: "0 0 8px" }}>
            Previous worksheet: {lastWorksheet ? <Link href={`/worksheets/${lastWorksheet.id}`}>{lastWorksheet.title} · {lastWorksheet.worksheet_date}</Link> : "None yet"}
          </p>
          <Link className="btn" href={`/students/${studentId}/worksheet/${subject.id}`} style={{ marginBottom: 12 }}>Generate worksheet</Link>

          <form action={recordLearning.bind(null, studentId, subject.id)}>
            <div className="row">
              <div><label>Topic taught</label>
                <select name="topic_id" defaultValue={rec?.id}>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.sequence}. {t.name}{progress[t.id] ? ` (${STATUS_LABEL[progress[t.id].status]})` : ""}</option>)}
                </select></div>
              <div><label>Status</label>
                <select name="status" defaultValue="assigned">
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></div>
            </div>
            <div className="row">
              <div><label>Questions done</label><input name="questions_completed" type="number" min="0" /></div>
              <div><label>Out of</label><input name="questions_total" type="number" min="0" /></div>
              <div><label>Date</label><input name="record_date" type="date" defaultValue={today.today} /></div>
            </div>
            <label>Next topic (leave Auto to follow the rules)</label>
            <select name="next_topic_id" defaultValue="">
              <option value="">Auto: advance only if Learned</option>
              {topics.map((t) => <option key={t.id} value={t.id}>{t.sequence}. {t.name}</option>)}
            </select>
            <label>Teacher's assessment (optional)</label>
            <input name="note" placeholder="e.g. confuses b and d" />
            <div style={{ marginTop: 12 }}><button className="btn">Save record</button></div>
          </form>

          <h2 style={{ marginTop: 18 }}>Last 6 days</h2>
          {six.length === 0 && <p className="muted">No records in the last 6 days.</p>}
          {six.map((r) => (
            <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0", display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div>
                <b>{r.record_date}</b> · {tname(r.topic_id)} <Pill status={r.status} /><br />
                <span className="muted">
                  {r.questions_total != null ? `${r.questions_completed ?? "?"}/${r.questions_total} done · ` : ""}
                  Next: {tname(r.next_topic_id)}{r.teacher_assessment ? ` · ${r.teacher_assessment}` : ""}
                </span>
              </div>
              <form action={deleteRecord.bind(null, studentId, r.id)}><button className="btn sec" style={{ padding: "4px 10px" }}>✕</button></form>
            </div>
          ))}

          <h2 style={{ marginTop: 18 }}>Topic progress</h2>
          {topics.map((t) => (
            <div key={t.id} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}>
              <span>{t.sequence}. {t.name}</span>
              {progress[t.id] ? <Pill status={progress[t.id].status} /> : <span className="muted">Not started</span>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

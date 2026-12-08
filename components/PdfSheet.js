import { PAGE_W, PAGE_H, PAD, rotate, fmtDate } from "@/lib/pdfLayout";

const FONT = '"Noto Sans Devanagari","Nirmala UI","Mangal","Segoe UI","Noto Sans",Arial,"Segoe UI Emoji","Noto Color Emoji","Apple Color Emoji",sans-serif';
const line = { borderBottom: "1.5px solid #333", height: 34, marginTop: 6 };

function Question({ q, n, answers }) {
  const box = { marginBottom: 18, fontSize: 18, lineHeight: 1.45 };
  const head = <div><b>{n}.</b> {q.type === "fill_blank" ? null : q.prompt}</div>;
  let body = null;
  if (q.type === "write") body = <div style={{ ...line, fontWeight: 700, color: "#111" }}>{answers ? q.answer : ""}</div>;
  else if (q.type === "fill_blank") {
    const parts = q.prompt.split(/_{2,}/);
    body = <div><b>{n}.</b> {parts.map((p, i) => (
      <span key={i}>{p}{i < parts.length - 1 && (answers
        ? <b style={{ textDecoration: "underline" }}>{q.answer}</b>
        : <span style={{ display: "inline-block", width: 70, borderBottom: "1.5px solid #333" }}>&nbsp;</span>)}</span>))}</div>;
  } else if (q.type === "mcq")
    body = <div style={{ display: "flex", gap: 28, flexWrap: "wrap", marginTop: 6 }}>{q.options.map((o, i) => (
      <span key={i}>{answers && o === q.answer ? "●" : "○"} {"abcd"[i]}) {o}</span>))}</div>;
  else if (q.type === "odd_one_out")
    body = <div style={{ display: "flex", gap: 22, marginTop: 6 }}>{q.options.map((o, i) => (
      <span key={i} style={{ fontSize: 34, border: "1.5px solid #333", borderRadius: 10, padding: "4px 14px", fontWeight: answers && o === q.answer ? 800 : 400, background: answers && o === q.answer ? "#ddd" : "#fff" }}>{o}</span>))}</div>;
  else if (q.type === "match") {
    const rights = rotate(q.pairs.map((p) => p.right));
    body = answers
      ? <div style={{ marginTop: 6 }}>{q.pairs.map((p, i) => <div key={i}>{p.left} → <b>{p.right}</b></div>)}</div>
      : <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, padding: "0 60px" }}>
          <div>{q.pairs.map((p, i) => <div key={i} style={{ height: 36 }}>{p.left} ●</div>)}</div>
          <div>{rights.map((r, i) => <div key={i} style={{ height: 36 }}>● {r}</div>)}</div></div>;
  } else if (q.type === "trace")
    body = <div>{[0, 1].map((r) => <div key={r} style={{ fontSize: 52, letterSpacing: 14, color: "#b5b5b5", height: 76, borderBottom: "1px dashed #bbb" }}>{(q.text + "  ").repeat(3)}</div>)}
      <div style={line} /></div>;
  else if (q.type === "count")
    body = <div><div style={{ fontSize: 28, letterSpacing: 4, lineHeight: "40px", marginTop: 4 }}>{Array.from({ length: q.count }, () => q.emoji).join(" ")}</div>
      <div style={{ marginTop: 8 }}>Answer: <span style={{ display: "inline-block", minWidth: 70, border: "1.5px solid #333", borderRadius: 6, padding: "2px 10px", textAlign: "center", fontWeight: 700 }}>{answers ? q.answer : "\u00a0"}</span></div></div>;
  return <div style={box}>{q.type === "fill_blank" ? body : <>{head}{body}</>}</div>;
}

export default function PdfSheet({ pages, meta, answers }) {
  const title = answers ? `${meta.title} — Answer Key (Teacher Copy)` : meta.title;
  const total = pages.length;
  const row = (label, value) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
      <b style={{ whiteSpace: "nowrap" }}>{label}:</b>
      <span style={{ flex: 1, borderBottom: "1.5px solid #333", minHeight: 24, paddingLeft: 4 }}>{value}</span>
    </div>
  );
  return (
    <>
      {pages.map((items, pi) => (
        <div key={pi} data-pdf-page style={{ width: PAGE_W, height: PAGE_H, boxSizing: "border-box", padding: PAD, background: "#fff", color: "#111", fontFamily: FONT, position: "relative", overflow: "hidden" }}>
          {pi === 0 ? (
            <>
              <div style={{ textAlign: "center", borderBottom: "3px solid #111", paddingBottom: 8 }}>
                <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: 4 }}>CHINMAY CLASSES</div>
                <div style={{ fontSize: 19, marginTop: 4 }}>{title}</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 28px", marginTop: 14, fontSize: 17 }}>
                {row("Student Name", meta.studentName)}{row("Class", meta.className)}
                {row("Subject", meta.subjectName)}{row("Date", fmtDate(meta.date))}
                <div style={{ gridColumn: "1 / span 2" }}>{row("Topic", meta.topicName)}</div>
              </div>
              <div style={{ margin: "12px 0 14px", fontSize: 15 }}><b>Instructions:</b> Complete all questions carefully.</div>
              {meta.note && <div style={{ border: "1.5px solid #333", borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 16 }}><b>Let's remember:</b> {meta.note}</div>}
            </>
          ) : (
            <div style={{ borderBottom: "2px solid #111", paddingBottom: 6, marginBottom: 14, display: "flex", justifyContent: "space-between", fontSize: 15 }}>
              <b style={{ letterSpacing: 2 }}>CHINMAY CLASSES</b><span>{title} · {meta.studentName}</span>
            </div>
          )}
          {items.map(({ q, n }) => <Question key={n} q={q} n={n} answers={answers} />)}
          <div style={{ position: "absolute", left: PAD, right: PAD, bottom: 22, display: "flex", justifyContent: "space-between", fontSize: 13, color: "#444", borderTop: "1px solid #999", paddingTop: 4 }}>
            <span>CHINMAY CLASSES</span><span>Page {pi + 1} of {total}</span>
          </div>
        </div>
      ))}
    </>
  );
}

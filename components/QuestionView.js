export default function QuestionView({ q, n, showAnswer }) {
  const ans = (t) => showAnswer && <div className="muted" style={{ color: "#12805c" }}>Answer: {t}</div>;
  let body = null;
  if (q.type === "write") body = <>{ans(q.answer)}<div style={{ borderBottom: "1px solid #999", height: 28, marginTop: 6 }} /></>;
  else if (q.type === "fill_blank") body = ans(q.answer);
  else if (q.type === "mcq" || q.type === "odd_one_out")
    body = <><div style={{ display: "flex", gap: 16, flexWrap: "wrap", margin: "6px 0" }}>{q.options.map((o, i) => <span key={i}>({"abcd"[i]}) {o}</span>)}</div>{ans(q.answer)}</>;
  else if (q.type === "match") {
    const rights = q.pairs.map((p) => p.right); const shuffled = rights.map((_, i) => rights[(i + 1) % rights.length]);
    body = <><div style={{ display: "flex", justifyContent: "space-around", margin: "6px 0" }}>
      <div>{q.pairs.map((p, i) => <div key={i}>{p.left}</div>)}</div><div>{shuffled.map((r, i) => <div key={i}>{r}</div>)}</div></div>
      {ans(q.pairs.map((p) => `${p.left}→${p.right}`).join(", "))}</>;
  } else if (q.type === "trace") body = <div style={{ fontSize: 34, letterSpacing: 8, color: "#bbb", margin: "6px 0" }}>{q.text}</div>;
  else if (q.type === "count") body = <><div style={{ fontSize: 24, margin: "6px 0" }}>{Array.from({ length: q.count }, () => q.emoji).join(" ")}</div>{ans(q.answer)}</>;
  return (
    <div style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
      <b>{n}.</b> {q.prompt}
      {body}
    </div>
  );
}

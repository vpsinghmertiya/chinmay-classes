export function BarChart({ data, color = "#1f4fd8", unit = "", max }) {
  const m = max || Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120 }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: 12 }}>{d.value}{unit}</div>
          <div style={{ height: Math.round((80 * d.value) / m), minHeight: d.value ? 3 : 0, background: color, borderRadius: "4px 4px 0 0" }} />
          <div style={{ fontSize: 11, color: "#667085" }}>{d.label}</div>
        </div>
      ))}
    </div>
  );
}

const SEG = [["learned", "#12805c", "Mastered"], ["needs_practice", "#b54708", "Needs practice"], ["not_learned", "#b42318", "Not learned"], ["in_progress", "#1f4fd8", "In progress"], ["untouched", "#d0d5dd", "Not started"]];
export function StackedBar({ b }) {
  return (
    <div>
      <div style={{ display: "flex", height: 16, borderRadius: 8, overflow: "hidden", background: "#eef0f3" }}>
        {SEG.map(([k, c]) => (b[k] ? <div key={k} style={{ width: `${(100 * b[k]) / b.total}%`, background: c }} /> : null))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", fontSize: 12, marginTop: 4, color: "#475467" }}>
        {SEG.filter(([k]) => b[k]).map(([k, c, l]) => <span key={k}><span style={{ color: c }}>■</span> {l} {b[k]}</span>)}
      </div>
    </div>
  );
}

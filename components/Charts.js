export function BarChart({ data, color = "#142B49", unit = "", max }) {
  const m = max || Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", height: 120, background: 'var(--surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', border: '1px solid var(--border)' }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: "0.875rem", fontWeight: 500, marginBottom: 'var(--space-1)', color: 'var(--text)' }}>{d.value}{unit}</div>
          <div style={{ height: Math.round((80 * d.value) / m), minHeight: d.value ? 6 : 0, background: color, borderRadius: "var(--radius-sm) var(--radius-sm) 0 0" }} />
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 'var(--space-1)' }}>{d.label}</div>
        </div>
      ))}
    </div>
  );
}

const SEG = [
  ["learned", "#12805c", "Mastered"],
  ["needs_practice", "#b54708", "Needs practice"],
  ["not_learned", "#b42318", "Not learned"],
  ["in_progress", "#142B49", "In progress"],
  ["untouched", "#cbd5e1", "Not started"]
];

export function StackedBar({ b }) {
  if (!b || b.total === 0) {
    return (
      <div style={{ padding: 'var(--space-4)', textAlign: 'center', color: 'var(--text-muted)' }}>
        No progress data yet
      </div>
    );
  }

  const total = b.total;
  return (
    <div>
      <div style={{ display: "flex", height: 20, borderRadius: "var(--radius-md)", overflow: "hidden", background: "#f1f5f9" }}>
        {SEG.map(([k, c]) => (b[k] && b[k] > 0 ? (
          <div key={k} style={{ width: `${(100 * b[k]) / total}%`, background: c }} />
        ) : null))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", fontSize: "0.8125rem", marginTop: "var(--space-3)", color: "#475467" }}>
        {SEG.filter(([k]) => b[k] && b[k] > 0).map(([k, c, l]) => (
          <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: c }} />
            {l} <span style={{ fontWeight: 500 }}>{b[k]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
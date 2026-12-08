export function weekStart(d) {
  const dt = new Date(d + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7)); // Monday
  return dt.toISOString().slice(0, 10);
}
// Distinct topics reaching `status` per week, oldest -> newest
export function weeklyTopicCounts(records, status, weeks, todayStr) {
  const start = weekStart(todayStr);
  const keys = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(start + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 7 * i);
    keys.push(d.toISOString().slice(0, 10));
  }
  const sets = Object.fromEntries(keys.map((k) => [k, new Set()]));
  records.filter((r) => r.status === status && r.topic_id).forEach((r) => {
    const k = weekStart(r.record_date);
    if (sets[k]) sets[k].add(r.topic_id);
  });
  return keys.map((k) => ({ label: k.slice(8) + "/" + k.slice(5, 7), value: sets[k].size }));
}
export function breakdown(topics, progress) {
  const b = { learned: 0, needs_practice: 0, not_learned: 0, in_progress: 0, untouched: 0, total: topics.length };
  topics.forEach((t) => { const p = progress[t.id]; if (!p) b.untouched++; else b[p.status] = (b[p.status] || 0) + 1; });
  return b;
}

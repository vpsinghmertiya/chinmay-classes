export const STATUS_LABEL = {
  assigned: "Assigned", completed: "Completed", checked: "Checked",
  learned: "Learned", needs_practice: "Needs practice", not_learned: "Not learned",
};
export const ASSESSED = ["learned", "needs_practice", "not_learned"];
export const STATUS_COLOR = {
  assigned: "#667085", completed: "#1f4fd8", checked: "#1f4fd8",
  learned: "#12805c", needs_practice: "#b54708", not_learned: "#b42318",
};

// topics: sorted by sequence. lastRec: latest daily record for this subject (or undefined).
// Never advances unless the teacher marked the last topic "learned".
export function recommend(topics, progress, lastRec) {
  if (!topics.length) return null;
  if (!lastRec || !lastRec.topic_id) {
    return topics.find((t) => progress[t.id]?.status !== "learned") || topics[topics.length - 1];
  }
  const idx = topics.findIndex((t) => t.id === lastRec.topic_id);
  if (idx === -1) return topics[0];
  if (lastRec.status === "learned") return topics[idx + 1] || topics[idx];
  return topics[idx];
}

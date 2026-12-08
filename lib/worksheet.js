export const TYPES = ["write", "fill_blank", "mcq", "match", "trace", "count", "odd_one_out"];
const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const str = (s) => (typeof s === "string" ? s.trim() : "");

export const questionKey = (q) =>
  norm(q.prompt) + "|" + norm(JSON.stringify(q.options || q.pairs || q.emoji || q.text || ""));

export function defaultCount(className) {
  return className === "Nursery" ? 8 : 10;
}
export function baseDifficulty(level) {
  return { Beginner: 1, Developing: 2, Proficient: 3, Advanced: 4 }[level] || 1;
}
export function defaultMode(lastStatus) {
  if (!lastStatus) return "new";
  if (lastStatus === "learned") return "new";
  if (lastStatus === "not_learned") return "simple";
  return "practice";
}

// Validate AI output. Invalid questions are dropped; the batch is rejected if too few remain.
export function validateQuestions(parsed, { count, previousKeys = [] }) {
  const errors = [];
  const qs = Array.isArray(parsed?.questions) ? parsed.questions : null;
  if (!qs) return { errors: ["Response has no questions array"], questions: [] };
  const prev = new Set(previousKeys);
  const seen = new Set();
  const out = [];
  qs.forEach((q, i) => {
    const err = (m) => errors.push(`Q${i + 1}: ${m}`);
    if (!q || typeof q !== "object") return err("not an object");
    if (!TYPES.includes(q.type)) return err("unknown type " + q.type);
    const prompt = str(q.prompt);
    if (!prompt) return err("missing prompt");
    let c = { type: q.type, prompt };
    if (q.type === "write") {
      if (!str(String(q.answer ?? ""))) return err("missing answer");
      c.answer = String(q.answer).trim();
    } else if (q.type === "fill_blank") {
      if (!prompt.includes("__")) return err("fill_blank needs ____ in prompt");
      if (!str(String(q.answer ?? ""))) return err("missing answer");
      c.answer = String(q.answer).trim();
    } else if (q.type === "mcq" || q.type === "odd_one_out") {
      const opts = Array.isArray(q.options) ? q.options.map((o) => str(String(o))).filter(Boolean) : [];
      if (opts.length < 3 || opts.length > 4) return err("needs 3 or 4 options");
      if (new Set(opts.map(norm)).size !== opts.length) return err("duplicate options");
      const ans = str(String(q.answer ?? ""));
      if (!opts.some((o) => norm(o) === norm(ans))) return err("answer is not one of the options");
      c.options = opts; c.answer = opts.find((o) => norm(o) === norm(ans));
    } else if (q.type === "match") {
      const pairs = Array.isArray(q.pairs) ? q.pairs.map((p) => ({ left: str(String(p?.left ?? "")), right: str(String(p?.right ?? "")) })) : [];
      if (pairs.length < 3 || pairs.length > 5) return err("needs 3 to 5 pairs");
      if (pairs.some((p) => !p.left || !p.right)) return err("empty pair side");
      c.pairs = pairs;
    } else if (q.type === "trace") {
      const text = str(q.text);
      if (!text || text.length > 20) return err("trace text missing or too long");
      c.text = text;
    } else if (q.type === "count") {
      const n = Number(q.count);
      const emoji = str(q.emoji);
      if (!Number.isInteger(n) || n < 1 || n > 20) return err("count must be 1-20");
      if (!emoji || emoji.length > 8) return err("needs one emoji");
      c.emoji = emoji; c.count = n; c.answer = String(n);
    }
    const key = questionKey(c);
    if (seen.has(key)) return err("duplicate in this worksheet");
    if (prev.has(key)) return err("repeats a previous question");
    seen.add(key);
    out.push(c);
  });
  const need = Math.max(3, Math.ceil(count * 0.7));
  if (out.length < need) {
    errors.unshift(`Only ${out.length} valid questions, need at least ${need}`);
    return { errors, questions: [] };
  }
  return { errors: [], questions: out.slice(0, count) };
}

const MODE_TEXT = {
  new: "Introduce this topic. Start easy and increase difficulty gradually through the worksheet.",
  practice: "The student has seen this topic but needs more practice. Write completely fresh questions at similar difficulty, targeting common weak points.",
  simple: "The student has NOT learned this topic yet. Make questions simpler than usual with small steps, and include a teaching_note: 1-3 child-friendly sentences the teacher can read aloud to re-explain the topic.",
};

export function buildPrompt(c) {
  const hindi = c.subjectLanguage === "Hindi";
  const devanagari = hindi || c.subjectLanguage === "Sanskrit";
  return `You are an experienced primary-school teacher at CHINMAY CLASSES creating one printable worksheet.

Student class: ${c.className}. Learning level: ${c.level}.
Subject: ${c.subjectName}${devanagari ? (hindi ? " (write ALL text in Hindi, Devanagari script)" : " (write ALL text in Sanskrit, Devanagari script)") : " (write in simple English)"}.
Topic: ${c.topicName}${c.objective ? ` — goal: ${c.objective}` : ""}.
Mode: ${MODE_TEXT[c.mode]}
Difficulty: ${c.difficulty} on a scale of 1 (easiest) to 5. Number of questions: ${c.count}.
${c.mastered.length ? `Topics already mastered (may be lightly reused): ${c.mastered.join("; ")}.` : ""}
${c.revision.length ? `Topics needing revision: ${c.revision.join("; ")}.` : ""}
${c.teacherNote ? `Teacher's instruction: ${c.teacherNote}` : ""}
${c.previous.length ? `Do NOT repeat these earlier questions:\n- ${c.previous.slice(0, 40).join("\n- ")}` : ""}

Rules:
- Age-appropriate for ${c.className}; original, clear, short questions; stay strictly on the topic.
- Pictures can only be common emoji (🍎 🐶 ⭐ 🔵 🚗 etc.); no copyrighted characters.
- Vary question types.

Allowed question types (use exactly these JSON shapes):
{"type":"write","prompt":"...","answer":"..."}
{"type":"fill_blank","prompt":"A, B, ____, D","answer":"C"}   (prompt must contain ____)
{"type":"mcq","prompt":"...","options":["..","..",".."],"answer":"one of the options"}   (3-4 options)
{"type":"odd_one_out","prompt":"Circle the odd one out","options":["🍎","🍌","🚗"],"answer":"🚗"}
{"type":"match","prompt":"Match the pairs","pairs":[{"left":"A","right":"🍎"},{"left":"B","right":"🏀"},{"left":"C","right":"🐱"}]}   (3-5 pairs)
{"type":"trace","prompt":"Trace the letter","text":"A a"}
{"type":"count","prompt":"Count and write the number","emoji":"🍎","count":5}   (count 1-20)

Return ONLY JSON: {"teaching_note": string or null, "questions": [ ... exactly ${c.count} questions ... ]}`;
}

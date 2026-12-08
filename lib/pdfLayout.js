// A4 at 96dpi
export const PAGE_W = 794;
export const PAGE_H = 1123;
export const PAD = 48;
const FOOTER = 34;
const HEADER_FIRST = 250;
const HEADER_NEXT = 56;
const NOTE_H = 90;

const lines = (s, per) => Math.max(1, Math.ceil(String(s || "").length / per));
export function estimateHeight(q) {
  const p = 28 * lines(q.prompt, 55) + 10;
  const pad = 18;
  switch (q.type) {
    case "write": return p + 46 + pad;
    case "fill_blank": return p + 20 + pad;
    case "mcq": return p + 40 + pad;
    case "odd_one_out": return p + 84 + pad;
    case "match": return p + 36 * q.pairs.length + pad;
    case "trace": return p + 2 * 76 + 46 + pad;
    case "count": return p + 40 * Math.ceil(q.count / 8) + 50 + pad;
    default: return p + 60 + pad;
  }
}

// Greedy packing; estimates are deliberately generous so nothing overflows a page.
export function paginate(questions, hasNote) {
  const full = PAGE_H - 2 * PAD - FOOTER;
  const pages = [[]];
  let used = HEADER_FIRST + (hasNote ? NOTE_H : 0);
  questions.forEach((q, i) => {
    const h = estimateHeight(q);
    if (used + h > full && pages[pages.length - 1].length > 0) {
      pages.push([]); used = HEADER_NEXT;
    }
    pages[pages.length - 1].push({ q, n: i + 1 });
    used += h;
  });
  return pages;
}
export const rotate = (arr) => arr.map((_, i) => arr[(i + 1) % arr.length]);
export const fmtDate = (d) => (d ? d.split("-").reverse().join("-") : "");

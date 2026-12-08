const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function askGemini(prompt, timeoutMs = 45000) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server.");
  const primary = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallback = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  // Nov 2026: gemini-3.8-flash has a known JSON-mode latency regression (TTFB 13-59s).
  // Mitigation: try fallback (lite) first for JSON jobs, then primary; low thinking; generous timeout.
  const order = [fallback !== primary ? fallback : primary, primary];
  let lastErr = new Error("AI request failed");
  for (let attempt = 0; attempt < order.length; attempt++) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${order[attempt]}:generateContent`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            // LOW thinking = fewer internal tokens = faster replies on Gemini 3.x
            thinkingConfig: { thinkingLevel: process.env.GEMINI_THINKING || "low" },
          },
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`AI service is busy (${res.status}). Try again in a minute.`);
        await sleep(1500);
        continue;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message || `AI error ${res.status}`);
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      if (!text) throw new Error("AI returned no content (it may have been blocked). Try again.");
      return text;
    } catch (e) {
      clearTimeout(timer);
      if (e.name === "AbortError") {
        lastErr = new Error("The AI took too long to answer. Please tap Generate again.");
        continue; // try the next model instead of failing immediately
      }
      throw e;
    }
  }
  throw lastErr;
}

export function parseJson(text) {
  const t = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(t);
}

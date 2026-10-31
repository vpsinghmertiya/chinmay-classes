const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function askGemini(prompt, timeoutMs = 45000) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server.");
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let lastErr = new Error("AI request failed");
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.8,
            responseMimeType: "application/json",
            // Optional speed-up: set GEMINI_THINKING (e.g. "low") in Vercel to reduce thinking time.
            ...(process.env.GEMINI_THINKING ? { thinkingConfig: { thinkingLevel: process.env.GEMINI_THINKING } } : {}),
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
      if (e.name === "AbortError") throw new Error("The AI took too long to answer. Please tap Generate again.");
      throw e;
    }
  }
  throw lastErr;
}

export function parseJson(text) {
  const t = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(t);
}

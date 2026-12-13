// Tags comments with Gemini. Key lives only in Vercel env (GEMINI_API_KEY).
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const hits = new Map();
export const config = { maxDuration: 30 };
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const ip = (req.headers["x-forwarded-for"] || "x").split(",")[0];
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 600000);
  if (h.length >= 20) return res.status(429).json({ error: "rate_limited" });
  h.push(now); hits.set(ip, h);
  const key = process.env.GEMINI_API_KEY;
  const prompt = String((req.body && req.body.prompt) || "").slice(0, 8000);
  if (!key || !prompt) return res.status(500).json({ error: "not configured" });
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" } })
      });
      const j = await r.json();
      const text = j?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      if (r.ok && text) return res.status(200).json({ text });
      console.error("gemini", r.status, JSON.stringify(j).slice(0, 300));
    } catch (e) { console.error(e); }
    await new Promise(r => setTimeout(r, 800 * (i + 1)));
  }
  return res.status(502).json({ error: "ai_failed" });
}

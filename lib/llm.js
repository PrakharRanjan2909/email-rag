import crypto from "node:crypto";

// ==== Provider selection ====
const PROVIDER = (process.env.LLM_PROVIDER || "azure").toLowerCase();

// Common prompt (identical across providers)
function buildPrompt({ subject, content }) {
  // NOTE: we ask for strict JSON so parsing is predictable
  return `
You are an assistant that summarizes emails for a professional dashboard.

Return a STRICT JSON object with keys:
- "summary": string (<= 5 lines, concise)
- "actions": string[] (actionable tasks with dates if present)
- "entities": string[] (important names, companies, amounts)

Email Subject: ${subject}

Email Body:
"""
${content.slice(0, 16000)}
"""
`;
}

function sha1(s) {
  return crypto.createHash("sha1").update(s).digest("hex");
}

function stripHtml(html) {
  if (!html) return "";
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function coerceJson(text) {
  // Models sometimes wrap JSON in ```json ... ```
  const codeFence = text.match(/```json([\s\S]*?)```/i);
  const raw = codeFence ? codeFence[1] : text;
  try {
    return JSON.parse(raw);
  } catch {
    // Try to extract the first {...} block
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* ignore */
      }
    }
  }
  // Fallback
  return { summary: (text || "").trim(), actions: [], entities: [] };
}

// ================= GEMINI =================

// ================= GEMINI =================
async function summarizeWithGemini({ subject, text, html }) {
  // 1) Env checks (clear error if missing)
  if (!process.env.GOOGLE_API_KEY) {
    const e = new Error("Gemini: GOOGLE_API_KEY is not set");
    e.status = 500;
    throw e;
  }
  const modelName = process.env.GEMINI_MODEL || "gemini-1.5-pro";

  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

    // Ask Gemini to output JSON directly
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    const content = text || stripHtml(html || "");
    const prompt = buildPrompt({ subject, content });

    // Send a simple text prompt (no parts array)
    const result = await model.generateContent(prompt);
    const out = result?.response?.text?.() || "";

    const parsed = coerceJson(out);

    return {
      summaryText: parsed.summary || out,
      actionsJson: JSON.stringify(parsed.actions || []),
      entitiesJson: JSON.stringify(parsed.entities || []),
      model: modelName,
      promptHash: sha1(prompt),
    };
  } catch (err) {
    // Surface helpful info; Gemini often returns 400 with a message
    const status = err?.status || err?.response?.status || 500;
    const message =
      err?.error?.message || err?.message || "Gemini summarization failed";
    const e = new Error(`Gemini error (${status}): ${message}`);
    e.status = status; // this will propagate to /api/summarize
    throw e;
  }
}

// ================= AZURE OPENAI (GPT) =================
async function summarizeWithAzure({ subject, text, html }) {
  const { default: OpenAI } = await import("openai");

  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const apiKey = process.env.AZURE_OPENAI_API_KEY;
  const apiVersion =
    process.env.AZURE_OPENAI_API_VERSION || "2024-02-15-preview";
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT; // e.g., "gpt-4o-mini"

  if (!endpoint || !apiKey || !deployment) {
    throw new Error(
      "Azure OpenAI env vars missing (endpoint/api key/deployment)"
    );
  }

  const client = new OpenAI({
    apiKey,
    baseURL: `${endpoint}/openai/deployments/${deployment}`,
    defaultHeaders: { "api-key": apiKey },
    defaultQuery: { "api-version": apiVersion },
  });

  const content = text || stripHtml(html || "");
  const prompt = buildPrompt({ subject, content });

  const resp = await client.chat.completions.create({
    model: "", // ignored by Azure when using path-based deployments
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
  });

  const textOut = resp.choices?.[0]?.message?.content?.trim() || "";
  const parsed = coerceJson(textOut);

  return {
    summaryText: parsed.summary || textOut,
    actionsJson: JSON.stringify(parsed.actions || []),
    entitiesJson: JSON.stringify(parsed.entities || []),
    model: deployment,
    promptHash: sha1(prompt),
  };
}

// ================ PUBLIC API ================
export async function summarizeEmail({ subject, text, html }) {
  if (PROVIDER === "gemini") {
    return summarizeWithGemini({ subject, text, html });
  }
  // default to azure
  return summarizeWithAzure({ subject, text, html });
}

// Optional: allow per-request override (e.g., from query/header)
export async function summarizeEmailWithProvider({
  subject,
  text,
  html,
  provider,
}) {
  const p = (provider || PROVIDER).toLowerCase();
  if (p === "gemini") return summarizeWithGemini({ subject, text, html });
  if (p === "azure") return summarizeWithAzure({ subject, text, html });
  throw new Error(`Unknown provider: ${provider}`);
}

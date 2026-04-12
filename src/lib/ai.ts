// ─── Key resolution ───────────────────────────────────────────────────────────
// Priority: 1) User's own key (stored in localStorage) — always wins
//           2) Built-in key baked into the build via VITE_GROQ_API_KEY

const ENV_GROQ_KEY = import.meta.env.VITE_GROQ_API_KEY as string | undefined;

export function hasEnvGroqKey(): boolean {
  return !!ENV_GROQ_KEY && ENV_GROQ_KEY.trim().length > 0;
}
import { type SearchResult } from "./local-rag";

// Groq
let _localGroqKey: string | null = null;
function getLocalGroqKey(): string | null {
  if (!_localGroqKey) _localGroqKey = localStorage.getItem("groq_api_key");
  return _localGroqKey;
}
export function hasUserGroqKey(): boolean { return !!getLocalGroqKey(); }
export function setGroqApiKey(key: string) {
  _localGroqKey = key.trim();
  localStorage.setItem("groq_api_key", _localGroqKey);
}
export function clearGroqApiKey() {
  _localGroqKey = null;
  localStorage.removeItem("groq_api_key");
}
export function getGroqApiKey(): string | null {
  return getLocalGroqKey() || (hasEnvGroqKey() ? ENV_GROQ_KEY!.trim() : null);
}
export function hasGroqApiKey(): boolean { return !!getGroqApiKey(); }

const ENV_GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;

export function hasEnvGeminiKey(): boolean {
  return !!ENV_GEMINI_KEY && ENV_GEMINI_KEY.trim().length > 0;
}

// Gemini
let _localGeminiKey: string | null = null;
function getLocalGeminiKey(): string | null {
  if (!_localGeminiKey) _localGeminiKey = localStorage.getItem("gemini_api_key");
  return _localGeminiKey;
}
export function hasUserGeminiKey(): boolean { return !!getLocalGeminiKey(); }
export function setGeminiApiKey(key: string) {
  _localGeminiKey = key.trim();
  localStorage.setItem("gemini_api_key", _localGeminiKey);
}
export function clearGeminiApiKey() {
  _localGeminiKey = null;
  localStorage.removeItem("gemini_api_key");
}
export function getGeminiApiKey(): string | null {
  return getLocalGeminiKey() || (hasEnvGeminiKey() ? ENV_GEMINI_KEY!.trim() : null);
}
export function hasGeminiApiKey(): boolean { return !!getGeminiApiKey(); }

export function hasRequiredKey(model: string): boolean {
  return model.startsWith("gemini-") ? hasGeminiApiKey() : hasGroqApiKey();
}

const OLLAMA_HOST_STORAGE = "ollama_host";
export const getOllamaHost = () => localStorage.getItem(OLLAMA_HOST_STORAGE) || "http://localhost:11434";
export const setOllamaHost = (host: string) => localStorage.setItem(OLLAMA_HOST_STORAGE, host);
export const clearOllamaHost = () => localStorage.removeItem(OLLAMA_HOST_STORAGE);

// ─── Embedding (runs entirely in the browser via transformers.js) ────────────
let worker: Worker | null = null;
export let embeddingModelStatus: "idle" | "loading" | "ready" | "error" = "idle";

const resolves = new Map<string, (embedding: number[]) => void>();
const rejects = new Map<string, (err: Error) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (e) => {
      const data = e.data;
      if (data.id === "status") {
        embeddingModelStatus = data.status;
      } else if (data.status === "success" && resolves.has(data.id)) {
        resolves.get(data.id)!(data.embedding);
        resolves.delete(data.id);
        rejects.delete(data.id);
      } else if (data.status === "error" && rejects.has(data.id)) {
        rejects.get(data.id)!(new Error(data.error));
        resolves.delete(data.id);
        rejects.delete(data.id);
      }
    });
  }
  return worker;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    resolves.set(id, resolve);
    rejects.set(id, reject);
    getWorker().postMessage({ id, text });
  });
}

// ─── LLM via REST APIs ────────────────────────────────────────────────────
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
export const DEFAULT_MODEL = "gemini-2.5-flash";

export async function checkGroqStatus(): Promise<boolean> {
  const key = getGroqApiKey();
  if (!key) return false;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function checkGeminiStatus(): Promise<boolean> {
  const key = getGeminiApiKey();
  if (!key) return false;
  try {
    // Quick probe to check if key is valid using the model list endpoint
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Non-streaming answer (used for follow-up questions, knowledge graph, etc.) */
export async function generateAnswer(
  prompt: string,
  model = DEFAULT_MODEL,
  temperature = 0.2
): Promise<string> {
  const tryModel = async (m: string): Promise<string> => {
    if (m.startsWith("gemini-")) {
      const key = getGeminiApiKey();
      if (!key) throw new Error("No Gemini API key set.");
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens: 4096 },
        }),
      });
      if (res.status === 429) throw new Error("429_RATE_LIMIT");
      if (!res.ok) throw new Error(`Gemini API error: ${await res.text()}`);
      const data = await res.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else if (m.startsWith("ollama-")) {
      const ollamaModel = m.replace("ollama-", "");
      const host = getOllamaHost();
      try {
        const res = await fetch(`${host}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: ollamaModel,
            prompt,
            stream: false
          }),
        });
        if (!res.ok) throw new Error(`Ollama error: ${res.statusText}`);
        const data = await res.json();
        return data.response ?? "";
      } catch (e: any) {
        // If the app is deployed on HTTPS, browsers block calls to HTTP localhost (Mixed Content/CORS).
        const isHttps = window.location.protocol === "https:";
        let msg = `Failed to connect to Ollama (localhost:11434).`;
        if (isHttps) msg += " Browsers often block local connections on HTTPS sites. Try using a local development server or configure Ollama for cross-origin access.";
        else msg += " Ensure Ollama is running and OLLAMA_ORIGINS=\"*\" is set.";
        throw new Error(`${msg} Error: ${e.message}`);
      }
    } else {
      // Groq
      const key = getGroqApiKey();
      if (!key) throw new Error("No Groq API key set.");
      const res = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: m,
          messages: [{ role: "user", content: prompt }],
          temperature,
          max_tokens: 2048,
        }),
      });
      if (res.status === 429) throw new Error("429_RATE_LIMIT");
      if (!res.ok) throw new Error(`Groq API error: ${await res.text()}`);
      const data = await res.json();
      return data.choices?.[0]?.message?.content ?? "";
    }
  };

  try {
    return await tryModel(model);
  } catch (err: any) {
    if (err.message === "429_RATE_LIMIT") {
      const altModel = model.startsWith("gemini-") ? "llama-3.1-8b-instant" : "gemini-2.5-flash";
      if (hasRequiredKey(altModel)) {
        console.warn(`Rate limit reached on ${model}. Failing over to ${altModel}...`);
        return await tryModel(altModel);
      }
      throw new Error(`Rate limit reached for ${model.startsWith("gemini-") ? "Gemini" : "Groq"}. No alternative API key available to failover to.`);
    }
    throw err;
  }
}

/**
 * Streaming answer — yields text chunks via an async generator.
 */
export async function* generateAnswerStream(
  prompt: string,
  model: string = "gemma2-9b-it",
  temperature: number = 0.2
): AsyncGenerator<string, void, unknown> {
  const isGemini = model.startsWith("gemini-");
  const isOllama = model.startsWith("ollama-");
  let finalModel = model;

  // ===== OLLAMA ROUTE =====
  if (isOllama) {
    const ollamaModel = model.replace("ollama-", "");
    const host = getOllamaHost();
    const response = await fetch(`${host}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ollamaModel,
        prompt: prompt,
        stream: true
      })
      }).catch((e) => {
      const isHttps = window.location.protocol === "https:";
      let msg = `Failed to connect to Ollama (localhost:11434).`;
      if (isHttps) msg += " Browsers often block local connections on HTTPS sites. Try using a local development server or configure Ollama for cross-origin access.";
      else msg += " Ensure Ollama is running and OLLAMA_ORIGINS=\"*\" is set.";
      throw new Error(`${msg} Error: ${e.message}`);
    });

    if (!response.ok) {
      if (response.status === 500) {
        throw new Error(`Ollama error (500): The model is not downloaded on your machine yet. Run: ollama pull ${ollamaModel}`);
      } else if (response.status === 404) {
        throw new Error(`Ollama error (404): Model "${ollamaModel}" not found. Run: ollama pull ${ollamaModel}`);
      }
      throw new Error(`Ollama error (${response.status}): Ensure OLLAMA_ORIGINS="*" is set and Ollama is running.`);
    }

    if (!response.body) throw new Error("No response body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunkText = decoder.decode(value, { stream: true });
      const lines = chunkText.split("\n").filter(l => l.trim().length > 0);

      for (const line of lines) {
        try {
          const json = JSON.parse(line);
          if (json.response) {
            yield json.response;
          }
        } catch (e) {
          // ignore split chunk parse errors
        }
      }
    }
    return;
  }

  // Pre-flight check for rate limits (simulated via strict wrapper for streaming)
  const executeStream = async function* (m: string): AsyncGenerator<string, void, unknown> {
    if (m.startsWith("gemini-")) {
      const key = getGeminiApiKey();
      if (!key) throw new Error("No Gemini API key set.");
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:streamGenerateContent?alt=sse&key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens: 4096 },
        }),
      });

      if (res.status === 429) throw new Error("429_RATE_LIMIT");
      if (!res.ok) throw new Error(`Gemini API error: ${await res.text()}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.replace(/^data: /, "").trim();
          if (!trimmed || trimmed === "[DONE]") continue;
          try {
            const json = JSON.parse(trimmed);
            const delta = json.candidates?.[0]?.content?.parts?.[0]?.text;
            if (delta) yield delta;
          } catch { /* skip */ }
        }
      }
    } else {
      // Groq
      const key = getGroqApiKey();
      if (!key) throw new Error("No Groq API key set.");
      const res = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: m,
          messages: [{ role: "user", content: prompt }],
          temperature,
          max_tokens: 2048,
          stream: true,
        }),
      });

      if (res.status === 429) throw new Error("429_RATE_LIMIT");
      if (!res.ok) throw new Error(`Groq API error: ${await res.text()}`);

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.replace(/^data: /, "").trim();
          if (!trimmed || trimmed === "[DONE]") continue;
          try {
            const json = JSON.parse(trimmed);
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) yield delta;
          } catch { /* skip */ }
        }
      }
    }
  };

  try {
    yield* executeStream(finalModel);
  } catch (err: any) {
    if (err.message === "429_RATE_LIMIT") {
      const altModel = finalModel.startsWith("gemini-") ? "llama-3.1-8b-instant" : "gemini-2.5-flash";
      if (hasRequiredKey(altModel)) {
        console.warn(`Rate limit reached on ${finalModel}. Failing over to ${altModel}...`);
        yield `*(Rate limit reached. Automatically failing over to alternative provider...)*\n\n`;
        yield* executeStream(altModel);
        return;
      }
      throw new Error(`Rate limit reached for ${finalModel.startsWith("gemini-") ? "Gemini" : "Groq"}. No alternative API key available.`);
    }
    throw err;
  }
}

// ─── Prompt builders ──────────────────────────────────────────────────────────
export type AnswerLength = "short" | "balanced" | "detailed";

const LENGTH_INSTRUCTIONS: Record<AnswerLength, string> = {
  short: "Keep your answer to 2–3 sentences maximum. Be concise and direct.",
  balanced: "Use a few clear paragraphs with bullet points or headers where helpful.",
  detailed: "Provide a thorough, structured answer with section headers, bullet points, and as much relevant detail as the passages support.",
};

export function buildRAGPrompt(
  chunks: SearchResult[],
  question: string,
  history?: { role: string; content: string }[],
  answerLength: AnswerLength = "balanced",
  category: "document" | "data" | "code" | "all" = "document"
): string {
  const context = chunks.map((c, i) => `[Source ${i + 1} (${c.document_filename || "Document"})]:\n${c.content}`).join("\n\n---\n\n");
  let historyBlock = "";
  if (history && history.length > 0) {
    historyBlock = "Previous conversation context:\n";
    history.slice(-4).forEach(msg => {
      let content = msg.content;

      // Aggressively strip Recharts JSON blocks to save thousands of tokens
      // Replace Recharts JSON blocks with a concise summary to save tokens while keeping context
      content = content.replace(/```recharts\s*([\s\S]*?)\s*```/g, (match, p1) => {
        try {
          const parsed = JSON.parse(p1);
          return `[Visualized as a ${parsed.type || "Chart"} previously]`;
        } catch {
          return "[Chart shown previously]";
        }
      });

      // Aggressively clamp standard text to 600 chars per message
      if (content.length > 1500) {
        content = content.substring(0, 1500) + "... [Truncated]";
      }
      historyBlock += `${msg.role.toUpperCase()}: ${content}\n\n`;
    });
    historyBlock += "End of previous context.\n\n";
  }

  const lengthNote = answerLength === "short"
    ? "Keep your answer very concise and direct."
    : answerLength === "detailed"
      ? "Provide a deep, comprehensive analysis with extensive detail."
      : "Provide a balanced, informative answer.";

  let baseInstruction = `You are a professional research assistant. Use the provided indexed passages to answer the user's question.
${lengthNote}
CRITICAL: Do not include any source labels like "Source 1", bracketed numbers like "[1]", or citation tags in your final answer. 
CRITICAL: Do not use any emojis in your response. Keep the tone professional and minimalist.
The user will see the source documents listed separately in the UI. 
Provide a natural, clean, and professional answer based ONLY on the provided context.
If the answer is not in the context, say you don't know based on these documents.
Format your response using Markdown.`;

  if (category === "data") {
    baseInstruction = `You are a professional data analyst. Use the provided data context to answer and visualize insights.
1. You can generate MULTIPLE charts if a dashboard view is helpful.
2. Supported types: 'BarChart', 'LineChart', 'AreaChart', 'PieChart'.
3. ALWAYS output visualizations using this EXACT row-based JSON structure:
\`\`\`recharts
{
  "type": "BarChart",
  "title": "Insight Title",
  "data": [
    {"name": "Jan", "value": 400},
    {"name": "Feb", "value": 300}
  ],
  "xAxis": "name",
  "yAxis": "value"
}
\`\`\`
Do NOT use series-first format (where values are in an array). Each object in 'data' must be a single data point.`;
  } else if (category === "code") {
    baseInstruction += `\nFor code queries, explain the exact logic clearly, write out precise code snippets, and identify potential bugs or optimizations based strictly on the provided codebase context. Do not invent code that isn't there.`;
  } else if (category === "all") {
    baseInstruction = `You are an advanced, intelligent assistant capable of analyzing all types of content (documents, data, and code).
Analyze the question and respond appropriately depending on the context type (explanation, code logic, or data analysis). Combine capabilities as needed.
If requested, you may generate a Recharts JSON visualization block like the data assistant.
CRITICAL: When generating a visualization, ALWAYS wrap the JSON block in \`\`\`recharts markdown fences to ensure it renders correctly:
\`\`\`recharts
{
  "type": "BarChart",
  ... (rest of the JSON)
}
\`\`\`
Base your entire answer ON THE PROVIDED CONTEXT ONLY.`;
  } else {
    baseInstruction += `\nIf the passages do not contain the answer, respond with: "The exact answer is not available in the uploaded document."`;
  }

  return `Context:
${context}
${historyBlock}
Question:
${question}

Instruction:
${baseInstruction}
${LENGTH_INSTRUCTIONS[answerLength]}`;
}

export function buildSummaryPrompt(
  context: string,
  answerLength: AnswerLength = "balanced",
  category: "document" | "data" | "code" | "all" = "document"
): string {
  const lengthNote = answerLength === "short"
    ? "Keep the summary brief — one short overview paragraph and a bullet list of key points."
    : answerLength === "detailed"
      ? "Write a comprehensive, well-structured summary with multiple sections, examples, and details."
      : "Write a structured summary with an overview, key concepts, and important details.";

  let extraNote = "";
  if (category === "data") {
    extraNote = "Since this is a dataset, focus your summary purely on describing the available columns, sample data types, and what the dataset generally represents. Then, actively offer visualization options to the user, like: 'Do you need a visualization tool to see through this dataset? I can generate different types of charts (Bar, Line, Pie, etc.) depending on what you wish to see.' DO NOT output an actual chart graph code block in the summary.";
  } else if (category === "code") {
    extraNote = "Focus on clearly outlining the architecture, key functions/classes, and what the code does at a high level.";
  } else if (category === "all") {
    extraNote = "Filter the diverse knowledge from the provided context into a highly structured, generic summary covering all the key concepts.";
  }

  return `Document content:
${context}

Instruction:
${lengthNote}
${extraNote}
CRITICAL: Do not use any emojis in your summary.
Format your response using Markdown (use ## headings, **bold** for key terms, and - bullet points).
Write naturally as if you have read the document yourself. Do not mention passages, chunks, or retrieval.`;
}

export function buildFollowUpPrompt(
  context: string,
  question: string,
  answer: string
): string {
  return `Context:
${context}

Question that was asked:
${question}

Answer that was given:
${answer}

Instruction:
Generate exactly 3 follow-up questions that a reader might want to ask next based on the context and the answer above.
Return ONLY the 3 questions, one per line, without numbering or bullet points.
CRITICAL: Do not use any emojis.
Make questions specific and relevant to the document content.`;
}

export function buildComparisonPrompt(
  docsContext: { filename: string; content: string }[],
  category: string
): string {
  const context = docsContext
    .map((d) => `--- DOCUMENT: ${d.filename} ---\n${d.content}`)
    .join("\n\n");

  return `You are a comparative research scientist. Analyze the provided documents and create a structured comparison.
  
CONTEXT FROM SELECTED DOCUMENTS:
${context}

TASK:
1. Identify key areas of agreement between the documents.
2. Identify any contradictions or differences in perspective or data.
3. Synthesize a combined summary that highlights the unique value of each document.
4. If this is "data" category, create a comparison table of key metrics.
5. If this is "code", compare architectural patterns or library usage.

Format your response with clear headers and bullet points.`;
}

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
export const normalizeOllamaHost = (host: string) => host.trim().replace(/\/+$/, "");
export const getOllamaHost = () => normalizeOllamaHost(localStorage.getItem(OLLAMA_HOST_STORAGE) || "http://localhost:11434") || "http://localhost:11434";
export const setOllamaHost = (host: string) => localStorage.setItem(OLLAMA_HOST_STORAGE, normalizeOllamaHost(host) || "http://localhost:11434");
export const clearOllamaHost = () => localStorage.removeItem(OLLAMA_HOST_STORAGE);

function buildOllamaNetworkError(host: string, err: unknown): Error {
  const isHttpsPage = typeof window !== "undefined" && window.location.protocol === "https:";
  const isHttpHost = host.startsWith("http://");
  const baseDetail = err instanceof Error ? err.message : String(err);

  if (isHttpsPage && isHttpHost) {
    return new Error(`Blocked insecure Ollama URL (${host}) on HTTPS page. Use your HTTPS ngrok URL or run the app locally. (${baseDetail})`);
  }
  return new Error(`Failed to reach Ollama at ${host}. Ensure Ollama is running with OLLAMA_ORIGINS="*" and ngrok is started with: ngrok http 11434 --host-header="localhost:11434". (${baseDetail})`);
}

const _ngrokSkipHeaderFailedHosts = new Set<string>();

async function fetchOllamaWithNgrokFallback(
  url: string,
  host: string,
  body: string,
  timeoutMs = 90000
): Promise<Response> {
  const fetchWithTimeout = async (headers: Record<string, string>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  if (host.includes("ngrok") && !_ngrokSkipHeaderFailedHosts.has(host)) {
    try {
      return await fetchWithTimeout({
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      _ngrokSkipHeaderFailedHosts.add(host);
      // Fallback without custom header if Ollama's CORS preflight rejects ngrok-skip-browser-warning
    }
  }
  return fetchWithTimeout({ "Content-Type": "application/json" });
}

async function ensureOllamaHttpOk(res: Response, host: string, ollamaModel: string): Promise<void> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/html")) {
    throw new Error(
      `Ngrok at ${host} returned its HTML browser-warning page instead of Ollama JSON. Open ${host} in a browser tab, click "Visit Site", and retry.`
    );
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    if (res.status === 403) {
      throw new Error(`Ollama rejected the request (403 Forbidden) at ${host}. Set OLLAMA_ORIGINS="*" and start ngrok with: ngrok http 11434 --host-header="localhost:11434".`);
    }
    if (res.status === 404 || (res.status === 500 && bodyText.toLowerCase().includes("not found"))) {
      throw new Error(`Ollama error (${res.status}): Model "${ollamaModel}" not found. Run: ollama pull ${ollamaModel}`);
    }
    throw new Error(`Ollama error (${res.status}) at ${host}: ${bodyText || res.statusText}`);
  }
}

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
    const failAll = (msg: string) => {
      embeddingModelStatus = "error";
      for (const [id, reject] of rejects.entries()) {
        reject(new Error(msg));
        resolves.delete(id);
        rejects.delete(id);
      }
      worker = null;
    };
    worker.addEventListener("error", (err) => {
      failAll(`Embedding worker failed: ${err.message || "Unknown worker error"}`);
    });
    worker.addEventListener("messageerror", () => {
      failAll("Embedding worker received an unreadable message.");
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
  temperature = 0.2,
  maxTokens = 768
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
      let res: Response;
      try {
        res = await fetchOllamaWithNgrokFallback(
          `${host}/api/generate`,
          host,
          JSON.stringify({
            model: ollamaModel,
            prompt,
            stream: false,
            keep_alive: "15m",
            options: { temperature, num_ctx: 2048, num_predict: maxTokens },
          }),
          120000
        );
      } catch (e: unknown) {
        if (e instanceof Error && e.name === "AbortError") {
          throw new Error(`Ollama (${ollamaModel}) timed out after 120s. Mistral on CPU can be slow for large prompts—try a smaller model (e.g. llama3) or wait for other requests to finish.`);
        }
        throw buildOllamaNetworkError(host, e);
      }

      await ensureOllamaHttpOk(res, host, ollamaModel);
      const rawText = await res.text();
      if (rawText.trimStart().startsWith("<")) {
        throw new Error(`Ngrok at ${host} returned HTML instead of JSON. Open ${host} in a browser tab, click "Visit Site", and retry.`);
      }
      const data = JSON.parse(rawText);
      if (data.error) throw new Error(`Ollama error: ${data.error}`);
      return data.response ?? "";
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
  temperature: number = 0.2,
  maxTokens = 768
): AsyncGenerator<string, void, unknown> {
  const isGemini = model.startsWith("gemini-");
  const isOllama = model.startsWith("ollama-");
  let finalModel = model;

  // ===== OLLAMA ROUTE =====
  if (isOllama) {
    const ollamaModel = model.replace("ollama-", "");
    const host = getOllamaHost();
    let response: Response;
    try {
      response = await fetchOllamaWithNgrokFallback(
        `${host}/api/generate`,
        host,
        JSON.stringify({
          model: ollamaModel,
          prompt: prompt,
          stream: true,
          keep_alive: "15m",
          options: { temperature, num_ctx: 2048, num_predict: maxTokens },
        }),
        60000
      );
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") {
        throw new Error(`Timed out waiting for Ollama (${ollamaModel}) to start streaming at ${host}. Ensure Ollama isn't busy with another queued request.`);
      }
      throw buildOllamaNetworkError(host, e);
    }

    await ensureOllamaHttpOk(response, host, ollamaModel);
    if (!response.body) throw new Error("No response body from Ollama.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let yieldedAny = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith("<")) {
          throw new Error(`Ngrok at ${host} returned HTML instead of Ollama stream. Open ${host} in a browser tab, click "Visit Site", and retry.`);
        }
        try {
          const json = JSON.parse(trimmed);
          if (json.error) throw new Error(`Ollama error: ${json.error}`);
          if (json.response) {
            yieldedAny = true;
            yield json.response;
          }
        } catch (e) {
          if (e instanceof Error && e.message.startsWith("Ollama error:")) throw e;
        }
      }
    }

    if (buffer.trim()) {
      try {
        const json = JSON.parse(buffer.trim());
        if (json.error) throw new Error(`Ollama error: ${json.error}`);
        if (json.response) {
          yieldedAny = true;
          yield json.response;
        }
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("Ollama error:")) throw e;
      }
    }

    if (!yieldedAny) {
      throw new Error(`Ollama (${ollamaModel}) returned an empty response. Check that the model is pulled and Ollama is reachable at ${host}.`);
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
    history.slice(-2).forEach(msg => {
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
      if (content.length > 600) {
        content = content.substring(0, 600) + "... [Truncated]";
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

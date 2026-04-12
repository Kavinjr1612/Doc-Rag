const OLLAMA_BASE_URL = "http://localhost:11434";

export async function checkOllamaStatus(): Promise<boolean> {
  try {
    const res = await fetch(OLLAMA_BASE_URL, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const res = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "nomic-embed-text",
      input: text,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ollama embedding failed: ${err}`);
  }

  const data = await res.json();
  // Ollama /api/embed returns { embeddings: [[...]] } for single input
  const embedding = data.embeddings?.[0] ?? data.embedding;
  if (!embedding) throw new Error("No embedding returned from Ollama");
  return embedding;
}

export async function generateAnswer(prompt: string): Promise<string> {
  const res = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "llama3",
      prompt,
      stream: false,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Ollama generation failed: ${err}`);
  }

  const data = await res.json();
  return data.response ?? "";
}

export function buildRAGPrompt(context: string, question: string, history?: { role: string; content: string }[]): string {
  let historyBlock = "";
  if (history && history.length > 0) {
    historyBlock = "\nConversation so far:\n" +
      history.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n") +
      "\n";
  }

  return `Context:
${context}
${historyBlock}
Question:
${question}

Instruction:
Answer the question using only the passages provided above. Write naturally as if you have read the document yourself.
Do not reference sources, passages, context, or any retrieval process.
Use clear explanations with short paragraphs, bullet points, or section headers when appropriate.
Do not add external knowledge not found in the passages.
If the passages do not contain the answer, respond with: "The answer is not available in the uploaded document."`;
}

export function buildSummaryPrompt(context: string): string {
  return `Document content:
${context}

Instruction:
Write a structured summary of this document. Include:
- An overview section describing what the document is about
- Key concepts covered
- Important details or findings

Use section headers, bullet points, and short paragraphs for clarity.
Write naturally as if you have read the document yourself. Do not mention passages, chunks, or retrieval.`;
}

export function buildFollowUpPrompt(context: string, question: string, answer: string): string {
  return `Context:
${context}

Question that was asked:
${question}

Answer that was given:
${answer}

Instruction:
Generate exactly 3 follow-up questions that a reader might want to ask next based on the context and the answer above.
Return ONLY the 3 questions, one per line, without numbering or bullet points.
Make questions specific and relevant to the document content.`;
}

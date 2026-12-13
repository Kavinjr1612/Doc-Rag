import * as pdfjsLib from "pdfjs-dist";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { generateEmbedding } from "./ai";
import { saveDocumentToDB, saveFileToDB, loadDocumentsFromDB, deleteDocumentFromDB } from "./db";

// Set the worker source
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

export interface LocalChunk {
  id: string;
  content: string;
  chunk_index: number;
  document_id: string;
  embedding: number[];
  page?: number; // page number (1-indexed), available for PDF files
}

export interface LocalDocument {
  id: string;
  filename: string;
  filetype: string;
  category: "document" | "data" | "code";
  status: "processing" | "embedding" | "ready" | "error";
  chunk_count: number | null;
  error_message?: string;
  uploaded_at: string;
  chunks: LocalChunk[];
}

// In-memory store
let documents: LocalDocument[] = [];

export function getDocuments(): LocalDocument[] {
  return documents;
}

/** Load persisted documents from IndexedDB into memory. */
export async function loadPersistedDocuments(): Promise<LocalDocument[]> {
  try {
    const persisted = await loadDocumentsFromDB();
    documents = persisted.filter((d) => d.status === "ready");
    return documents;
  } catch (err) {
    console.warn("Failed to load persisted documents:", err);
    return [];
  }
}

export function getReadyChunks(): (LocalChunk & { document_filename: string, document_id: string })[] {
  return documents
    .filter((d) => d.status === "ready")
    .flatMap((d) => d.chunks.map((c) => ({ ...c, document_filename: d.filename, document_id: d.id })));
}

// ── Extractors ────────────────────────────────────────────────────────────────

export async function extractTextFromPdf(file: File): Promise<{ text: string; pageMap: { text: string; page: number }[] }> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pageMap: { text: string; page: number }[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((item: any) => item.str).join(" ").trim();
    if (text) pageMap.push({ text, page: i });
  }

  return {
    text: pageMap.map((p) => p.text).join("\n\n"),
    pageMap,
  };
}

export async function extractTextFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string ?? "");
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

export async function extractTextFromDocx(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || "";
}

export async function extractTextFromExcel(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  let fullText = "";
  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    if (csv.trim()) {
      fullText += `--- Sheet: ${sheetName} ---\n${csv}\n\n`;
    }
  }
  return fullText;
}

export function getFileCategory(file: File): { filetype: string, category: "document" | "data" | "code" } | null {
  const name = file.name.toLowerCase();
  if (name.match(/\.(pdf|txt|md|docx)$/)) {
    if (name.endsWith(".pdf")) return { filetype: "pdf", category: "document" };
    if (name.endsWith(".docx")) return { filetype: "docx", category: "document" };
    return { filetype: "text", category: "document" };
  }
  if (name.match(/\.(csv|xlsx|xls)$/)) return { filetype: "excel", category: "data" };
  if (name.match(/\.(ts|tsx|js|jsx|py|json|java|cpp|c|go|html|css|rs|rb)$/)) return { filetype: "code", category: "code" };
  return null;
}

// ── Chunking ──────────────────────────────────────────────────────────────────

/** Returns chunks with optional page tag, using a sliding window overlap for accuracy */
export function chunkTextWithPages(
  pageMap: { text: string; page: number }[],
  maxChars = 700,
  overlapChars = 150
): { text: string; page: number }[] {
  const result: { text: string; page: number }[] = [];
  
  if (pageMap.length === 0) return result;

  const fullText = pageMap.map((p) => p.text).join(" ");
  // We don't have perfect per-sentence page tracking if we merge, 
  // but we can chunk the merged text and find the closest page using rough word offsets.
  
  let i = 0;
  while (i < fullText.length) {
    let end = i + maxChars;
    // try to break at a period or space
    if (end < fullText.length) {
      let space = fullText.lastIndexOf(" ", end);
      let period = fullText.lastIndexOf(". ", end);
      if (period > i + maxChars / 2) end = period + 1;
      else if (space > i + maxChars / 2) end = space;
    } else {
      end = fullText.length;
    }
    
    const chunkText = fullText.slice(i, end).trim();
    if (chunkText.length > 50) {
      // Find approximate page by tracking how much of the original pageMap we've passed
      let charCount = 0;
      let approxPage = pageMap[0].page;
      for (const p of pageMap) {
        charCount += p.text.length + 1;
        if (charCount > i + chunkText.length / 2) {
          approxPage = p.page;
          break;
        }
      }
      result.push({ text: chunkText, page: approxPage });
    }
    
    // Slide window forward, keeping 'overlapChars'
    const oldI = i;
    i = end - overlapChars;
    // ensure we don't infinitely loop or go backwards
    if (i <= oldI) i = end; 
  }

  return result;
}

export function chunkText(text: string, maxChars = 700, overlapChars = 150): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    let end = i + maxChars;
    if (end < text.length) {
      let space = text.lastIndexOf(" ", end);
      let period = text.lastIndexOf(". ", end);
      if (period > i + maxChars / 2) end = period + 1;
      else if (space > i + maxChars / 2) end = space;
    } else {
      end = text.length;
    }
    
    const chunkContent = text.slice(i, end).trim();
    if (chunkContent.length > 50) chunks.push(chunkContent);
    
    const oldI = i;
    i = end - overlapChars;
    if (i <= oldI) i = end; 
  }
  return chunks;
}

// ── Processing ────────────────────────────────────────────────────────────────

export async function processDocument(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<LocalDocument> {
  const parsed = getFileCategory(file);
  if (!parsed) throw new Error("Unsupported file type.");
  
  const { filetype, category } = parsed;
  const docId = crypto.randomUUID();
  const doc: LocalDocument = {
    id: docId,
    filename: file.name,
    filetype,
    category,
    status: "processing",
    chunk_count: null,
    uploaded_at: new Date().toISOString(),
    chunks: [],
  };

  documents = [doc, ...documents];

  try {
    const arrayBuffer = await file.arrayBuffer();
    let rawChunks: { text: string; page?: number }[] = [];

    if (filetype === "pdf") {
      const { text, pageMap } = await extractTextFromPdf(file);
      if (!text.trim()) {
        doc.status = "error";
        doc.error_message = "Could not extract text from PDF. It may be image-based.";
        return doc;
      }
      rawChunks = chunkTextWithPages(pageMap);
    } else if (filetype === "docx") {
      const text = await extractTextFromDocx(file);
      if (!text.trim()) {
        doc.status = "error";
        doc.error_message = "Could not extract text from DOCX. It may be empty or corrupted.";
        return doc;
      }
      rawChunks = chunkText(text).map((t) => ({ text: t }));
    } else if (filetype === "excel") {
      const text = await extractTextFromExcel(file);
      if (!text.trim()) {
        doc.status = "error";
        doc.error_message = "File appears to be empty or unreadable.";
        return doc;
      }
      rawChunks = chunkText(text).map((t) => ({ text: t }));
    } else {
      const text = await extractTextFromFile(file);
      if (!text.trim()) {
        doc.status = "error";
        doc.error_message = "File appears to be empty.";
        return doc;
      }
      rawChunks = chunkText(text).map((t) => ({ text: t }));
    }

    doc.chunk_count = rawChunks.length;
    doc.status = "embedding";

    const localChunks: LocalChunk[] = [];
    for (let i = 0; i < rawChunks.length; i++) {
      onProgress?.(i, rawChunks.length);
      const embedding = await generateEmbedding(rawChunks[i].text);
      localChunks.push({
        id: `${docId}-chunk-${i}`,
        content: rawChunks[i].text,
        chunk_index: i,
        document_id: docId,
        embedding,
        ...(rawChunks[i].page !== undefined && { page: rawChunks[i].page }),
      });
    }
    onProgress?.(rawChunks.length, rawChunks.length);

    doc.chunks = localChunks;
    doc.status = "ready";

    await saveDocumentToDB(doc).catch((e) =>
      console.warn("Failed to persist document metadata:", e)
    );
    await saveFileToDB(docId, arrayBuffer).catch((e) =>
      console.warn("Failed to persist document file:", e)
    );

    return doc;
  } catch (err: any) {
    doc.status = "error";
    doc.error_message = err.message || "Processing failed";
    return doc;
  }
}

export async function removeDocument(docId: string) {
  documents = documents.filter((d) => d.id !== docId);
  await deleteDocumentFromDB(docId).catch((e) =>
    console.warn("Failed to delete document from DB:", e)
  );
}

export function getRepresentativePassages(filterDocIds?: string[], count = 8): string[] {
  let docs = documents.filter((d) => d.status === "ready");
  if (filterDocIds && filterDocIds.length > 0) {
    docs = docs.filter(d => filterDocIds.includes(d.id));
  }

  const allChunks = docs.flatMap((d) => d.chunks);
  if (allChunks.length === 0) return [];

  const step = Math.max(1, Math.floor(allChunks.length / count));
  const sampled: string[] = [];
  for (let i = 0; i < allChunks.length && sampled.length < count; i += step) {
    sampled.push(allChunks[i].content);
  }
  return sampled;
}



// ── Search ────────────────────────────────────────────────────────────────────

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export interface SearchResult {
  id: string;
  content: string;
  chunk_index: number;
  similarity: number;
  document_filename: string;
  document_id: string;
  page?: number;
}

function keywordSearchFallback(
  query: string,
  allChunks: (LocalChunk & { document_filename: string; document_id: string })[],
  topK: number
): SearchResult[] {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scored = allChunks.map((chunk) => {
    const lower = chunk.content.toLowerCase();
    let hits = 0;
    for (const term of terms) {
      if (lower.includes(term)) hits++;
    }
    const similarity = terms.length > 0 ? hits / terms.length : 0.1;
    return {
      id: chunk.id,
      content: chunk.content,
      chunk_index: chunk.chunk_index,
      similarity,
      document_filename: chunk.document_filename,
      document_id: chunk.document_id,
      page: chunk.page,
    };
  });

  return scored.sort((a, b) => b.similarity - a.similarity).slice(0, topK);
}

export async function searchChunks(
  query: string,
  topK = 3,
  threshold = 0.3,
  filterDocIds?: string[]
): Promise<SearchResult[]> {
  let allChunks = getReadyChunks();

  if (filterDocIds && filterDocIds.length > 0) {
    allChunks = allChunks.filter((c) => filterDocIds.includes(c.document_id));
  }

  if (allChunks.length === 0) return [];

  let queryEmbedding: number[];
  try {
    queryEmbedding = await Promise.race([
      generateEmbedding(query),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Embedding timed out")), 15000)
      ),
    ]);
  } catch (err) {
    console.warn("Embedding search failed/timed out, using keyword fallback:", err);
    return keywordSearchFallback(query, allChunks, topK);
  }

  const scored = allChunks.map((chunk) => ({
    id: chunk.id,
    content: chunk.content,
    chunk_index: chunk.chunk_index,
    similarity: cosineSimilarity(queryEmbedding, chunk.embedding),
    document_filename: chunk.document_filename,
    document_id: chunk.document_id,
    page: chunk.page,
  }));

  const top = scored
    .filter((s) => s.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  const deduped: SearchResult[] = [];
  for (const item of top) {
    const isDuplicate = deduped.some((existing) => {
      const shorter = Math.min(existing.content.length, item.content.length);
      const overlap = longestCommonSubstringLength(existing.content, item.content);
      return overlap / shorter > 0.8;
    });
    if (!isDuplicate) deduped.push(item);
  }

  return deduped.sort((a, b) => {
    if (Math.abs(a.similarity - b.similarity) < 0.05) {
      return a.chunk_index - b.chunk_index;
    }
    return b.similarity - a.similarity;
  });
}

function longestCommonSubstringLength(a: string, b: string): number {
  const sa = a.slice(0, 200).toLowerCase();
  const sb = b.slice(0, 200).toLowerCase();
  let best = 0;
  const table = new Uint16Array((sa.length + 1) * (sb.length + 1));
  const cols = sb.length + 1;
  for (let i = 1; i <= sa.length; i++) {
    for (let j = 1; j <= sb.length; j++) {
      if (sa[i - 1] === sb[j - 1]) {
        const val = table[(i - 1) * cols + (j - 1)] + 1;
        table[i * cols + j] = val;
        if (val > best) best = val;
      }
    }
  }
  return best;
}

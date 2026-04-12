import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import pdf from "npm:pdf-parse/lib/pdf-parse.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);

  try {
    const { documentId, storagePath } = await req.json();
    if (!documentId || !storagePath) throw new Error("Missing documentId or storagePath");

    // Download PDF from storage
    const { data: fileData, error: dlError } = await supabase.storage
      .from("pdfs")
      .download(storagePath);
    if (dlError) throw dlError;

    // Extract text using pdf-parse
    const arrayBuffer = await fileData.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);
    const pdfData = await pdf(buffer);
    const text = pdfData.text || "";

    if (!text.trim()) {
      await supabase.from("documents").update({
        status: "error",
        error_message: "Could not extract text from PDF. The PDF may be image-based.",
      }).eq("id", documentId);
      return new Response(JSON.stringify({ error: "No text extracted" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Chunk the text (~500 tokens ≈ ~2000 chars)
    const chunks = chunkText(text, 2000);

    // Store chunks WITHOUT embeddings — client will generate them via Ollama
    const chunkRecords = chunks.map((content, i) => ({
      document_id: documentId,
      content,
      chunk_index: i,
    }));

    const { data: insertedChunks, error: insertError } = await supabase
      .from("document_chunks")
      .insert(chunkRecords)
      .select("id, content, chunk_index");
    if (insertError) throw insertError;

    // Update document status
    await supabase.from("documents").update({
      status: "embedding",
      chunk_count: chunks.length,
    }).eq("id", documentId);

    return new Response(JSON.stringify({ success: true, chunks: insertedChunks }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("process-pdf error:", e);

    try {
      const { documentId } = await req.clone().json().catch(() => ({}));
      if (documentId) {
        await supabase.from("documents").update({
          status: "error",
          error_message: e instanceof Error ? e.message : "Unknown error",
        }).eq("id", documentId);
      }
    } catch {}

    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function chunkText(text: string, maxChars: number): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  let current = "";

  for (const sentence of sentences) {
    if (current.length + sentence.length > maxChars && current.length > 0) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current += (current ? " " : "") + sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  if (chunks.length === 0 && text.length > 0) {
    for (let i = 0; i < text.length; i += maxChars) {
      chunks.push(text.slice(i, i + maxChars));
    }
  }

  return chunks;
}

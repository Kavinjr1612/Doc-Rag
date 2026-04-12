import { useMemo } from "react";
import type { SearchResult } from "@/lib/local-rag";
import { PdfThumbnail } from "./PdfThumbnail";
import { ExternalLink } from "lucide-react";
import { Button } from "./ui/button";

interface PassageCardProps {
  chunk: SearchResult;
  index: number;
  query: string;
  showDocName: boolean;
  isFirst?: boolean;
  onOpenViewer?: (docId: string, page: number, text: string) => void;
}

function highlightBestSentence(content: string, query: string): React.ReactNode {
  const sentences = content.split(/(?<=[.!?])\s+/);
  if (sentences.length <= 1) return content;

  const queryWords = new Set(
    query.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
  );

  let bestIdx = 0;
  let bestScore = 0;

  sentences.forEach((sentence, idx) => {
    const words = sentence.toLowerCase().split(/\s+/);
    const score = words.filter((w) => queryWords.has(w)).length;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  if (bestScore === 0) return content;

  return (
    <>
      {sentences.map((sentence, idx) => (
        <span
          key={idx}
          className={idx === bestIdx ? "bg-primary/15 rounded px-0.5" : ""}
        >
          {sentence}
          {idx < sentences.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

export function PassageCard({ chunk, index, query, showDocName, isFirst, onOpenViewer }: PassageCardProps) {
  const relevanceLabel = useMemo(() => {
    if (chunk.similarity > 0.8) return "Highly relevant";
    if (chunk.similarity > 0.7) return "Relevant";
    return "Possibly relevant";
  }, [chunk.similarity]);

  return (
    <div className={`index-card flex gap-6 p-5 transition-all hover:bg-muted/30 ${isFirst ? 'border-primary/50 shadow-md ring-1 ring-primary/20' : ''}`}>
      {/* Visual Preview */}
      {chunk.page !== undefined && (
        <div className="flex-shrink-0 w-24 pt-1">
          <PdfThumbnail 
            docId={chunk.document_id} 
            pageNumber={chunk.page} 
            className="shadow-md"
            onClick={() => onOpenViewer?.(chunk.document_id, chunk.page!, chunk.content)}
          />
        </div>
      )}
      
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between mb-2">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono-data">
                Passage {index + 1}
              </span>
              {chunk.page !== undefined && (
                <span className="text-[10px] bg-primary/10 text-primary rounded px-1 py-0.5 font-mono-data">
                  p.{chunk.page}
                </span>
              )}
            </div>
            {showDocName && (
              <span className="text-[10px] text-primary/70 font-mono-data truncate max-w-[200px]">
                {chunk.document_filename}
              </span>
            )}
          </div>
          <div className="flex items-start gap-2">
            {isFirst && (
              <span className="text-[10px] bg-primary text-primary-foreground font-bold px-1.5 py-0.5 rounded tracking-wide uppercase">
                Most Accurate
              </span>
            )}
            <span className="score-badge font-bold">{relevanceLabel}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-primary transition-colors"
              title="Open in Document"
              onClick={() => onOpenViewer?.(chunk.document_id, chunk.page || 1, chunk.content)}
            >
              <ExternalLink className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-foreground font-serif-gen">
          {highlightBestSentence(chunk.content.replace(/\.{3,}/g, "...").trim(), query)}
        </p>
      </div>
    </div>
  );
}

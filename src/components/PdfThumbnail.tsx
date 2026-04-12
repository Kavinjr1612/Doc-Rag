import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Loader2, FileImage } from "lucide-react";
import { getFileBufferFromDB } from "@/lib/db";

interface PdfThumbnailProps {
  docId: string;
  pageNumber: number;
  className?: string;
  onClick?: () => void;
}

export const PdfThumbnail: React.FC<PdfThumbnailProps> = ({
  docId,
  pageNumber,
  className = "",
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    async function renderThumbnail() {
      try {
        const buffer = await getFileBufferFromDB(docId);
        if (!buffer || !active) return;

        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        if (!active) return;

        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 0.2 }); // Small scale for thumbnail

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({
          canvasContext: context,
          viewport: viewport,
        }).promise;

        setLoading(false);
      } catch (err) {
        console.warn("Failed to render PDF thumbnail:", err);
        setError(true);
        setLoading(false);
      }
    }

    renderThumbnail();
    return () => { active = false; };
  }, [docId, pageNumber]);

  return (
    <div 
      className={`relative cursor-pointer overflow-hidden border border-border/50 rounded-lg group transition-all hover:border-primary/50 shadow-sm ${className}`}
      onClick={onClick}
    >
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/50">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      )}
      
      {error ? (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/50 text-muted-foreground">
          <FileImage className="h-5 w-5 opacity-30" />
        </div>
      ) : (
        <canvas ref={canvasRef} className="w-full h-auto block bg-white" />
      )}
      
      <div className="absolute inset-0 bg-primary/0 group-hover:bg-primary/5 transition-colors duration-200" />
      <div className="absolute top-1 right-1 bg-black/50 text-[10px] text-white px-1.5 py-0.5 rounded backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity">
        Page {pageNumber}
      </div>
    </div>
  );
};

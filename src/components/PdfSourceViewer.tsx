import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Loader2, ChevronLeft, ChevronRight, X, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "./ui/button";
import { getFileBufferFromDB } from "@/lib/db";

interface PdfSourceViewerProps {
  docId: string;
  pageNumber: number;
  highlightText?: string;
  onClose: () => void;
}

export const PdfSourceViewer: React.FC<PdfSourceViewerProps> = ({
  docId,
  pageNumber,
  highlightText,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1.5);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(pageNumber);

  useEffect(() => {
    let active = true;

    async function renderPage() {
      setLoading(true);
      setError(null);
      try {
        const buffer = await getFileBufferFromDB(docId);
        if (!buffer) throw new Error("Document file not found in local storage.");

        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        if (!active) return;
        setNumPages(pdf.numPages);

        const page = await pdf.getPage(currentPage);
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        // Try to highlight text if provided
        if (highlightText && active) {
          const textContent = await page.getTextContent();
          const words = highlightText.split(/\s+/).filter(w => w.length > 3);
          
          // Simple heuristic: find items that contain significant parts of the highlight text
          for (const item of textContent.items as any[]) {
            const hasMatch = words.some(w => item.str.toLowerCase().includes(w.toLowerCase()));
            if (hasMatch) {
              const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
              context.fillStyle = "rgba(255, 255, 0, 0.3)";
              // Note: item.transform[4] and [5] are X,Y in PDF space
              // We need to map them to canvas space. pdf.js Util.transform help.
              context.fillRect(tx[4], tx[5] - item.height * scale, item.width * scale, item.height * scale);
            }
          }
        }

        setLoading(false);
      } catch (err: any) {
        console.error("PDF Render error:", err);
        setError(err.message || "Failed to load PDF.");
        setLoading(false);
      }
    }

    renderPage();
    return () => { active = false; };
  }, [docId, currentPage, scale, highlightText]);

  return (
    <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card border border-border shadow-2xl rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-muted/30">
          <div className="flex items-center gap-4">
            <h3 className="font-semibold">Document Viewer</h3>
            <div className="flex items-center gap-1 bg-background border border-border rounded-md px-2 py-1">
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-6 w-6" 
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(prev => prev - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-medium px-1">
                Page {currentPage} of {numPages || "?"}
              </span>
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-6 w-6"
                disabled={currentPage >= numPages}
                onClick={() => setCurrentPage(prev => prev + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            
            <div className="flex items-center gap-1 ml-2">
               <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setScale(s => Math.max(0.5, s - 0.25))}>
                 <ZoomOut className="h-4 w-4" />
               </Button>
               <span className="text-xs w-12 text-center">{Math.round(scale * 100)}%</span>
               <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setScale(s => Math.min(3, s + 0.25))}>
                 <ZoomIn className="h-4 w-4" />
               </Button>
            </div>
          </div>
          
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto bg-muted/20 p-8 flex justify-center">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 h-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Rendering document page...</p>
            </div>
          )}
          
          {error && (
            <div className="flex flex-col items-center justify-center gap-3 h-full text-destructive">
              <p className="font-medium">{error}</p>
              <Button variant="outline" onClick={onClose}>Close</Button>
            </div>
          )}

          <div className={`relative transition-opacity duration-300 ${loading ? 'opacity-0' : 'opacity-100'}`}>
            <canvas ref={canvasRef} className="shadow-lg border border-border bg-white rounded-sm" />
          </div>
        </div>
      </div>
    </div>
  );
};

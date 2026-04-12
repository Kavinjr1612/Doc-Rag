import { useState } from "react";
import { BookOpen, Terminal, Download, CheckCircle, ChevronDown, ChevronRight, ExternalLink, Cpu, FileText, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface StepProps {
  number: number;
  title: string;
  description: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Step({ number, title, description, children, defaultOpen = false }: StepProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button className="w-full flex items-start gap-4 p-4 rounded-md hover:bg-secondary/50 transition-colors text-left group">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
            {number}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </div>
          {open ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-1" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-1" />
          )}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="ml-12 mr-4 mb-4 pl-4 border-l-2 border-primary/20">
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="bg-foreground/5 border border-border rounded-md px-3 py-2 text-xs font-mono text-foreground overflow-x-auto my-2">
      <code>{children}</code>
    </pre>
  );
}

interface SetupGuideProps {
  ollamaAvailable: boolean | null;
  onClose: () => void;
}

export default function SetupGuide({ ollamaAvailable, onClose }: SetupGuideProps) {
  return (
    <Card className="border-primary/20">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-[0.15em] text-foreground">
              Setup Guide
            </h2>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
          This application lets you upload PDF documents and ask questions about their content using AI — all running locally on your machine. Follow these steps to get started.
        </p>

        {/* Status indicator */}
        <div className={`flex items-center gap-2 px-3 py-2 rounded-md mb-6 text-xs font-medium ${
          ollamaAvailable === true
            ? "bg-primary/10 text-primary border border-primary/20"
            : ollamaAvailable === false
            ? "bg-destructive/10 text-destructive border border-destructive/20"
            : "bg-muted text-muted-foreground border border-border"
        }`}>
          {ollamaAvailable === true ? (
            <>
              <CheckCircle className="h-3.5 w-3.5" />
              Ollama is running and connected
            </>
          ) : ollamaAvailable === false ? (
            <>
              <Cpu className="h-3.5 w-3.5" />
              Ollama is not detected — follow steps below
            </>
          ) : (
            <>
              <Cpu className="h-3.5 w-3.5" />
              Checking Ollama status...
            </>
          )}
        </div>

        <div className="space-y-1">
          <Step
            number={1}
            title="Install Ollama"
            description="Download and install the Ollama application"
            defaultOpen={ollamaAvailable === false}
          >
            <p className="text-xs text-muted-foreground mb-2">
              Ollama runs AI models locally on your computer. Visit the official website to download:
            </p>
            <a
              href="https://ollama.com/download"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
            >
              <Download className="h-3 w-3" />
              Download Ollama
              <ExternalLink className="h-3 w-3" />
            </a>
            <p className="text-xs text-muted-foreground mt-3">
              Supported platforms: macOS, Windows, and Linux.
            </p>
          </Step>

          <Step
            number={2}
            title="Download Required Models"
            description="Pull the language and embedding models"
          >
            <p className="text-xs text-muted-foreground mb-2">
              Open your terminal and run these two commands to download the required models:
            </p>
            <div className="space-y-1">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">
                  Language model (for answering questions)
                </p>
                <CodeBlock>ollama pull llama3</CodeBlock>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">
                  Embedding model (for document search)
                </p>
                <CodeBlock>ollama pull nomic-embed-text</CodeBlock>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Each model is several gigabytes. The download may take a few minutes depending on your connection.
            </p>
          </Step>

          <Step
            number={3}
            title="Start Ollama"
            description="Make sure Ollama is running in the background"
          >
            <p className="text-xs text-muted-foreground mb-2">
              After installation, start Ollama. On most systems, it runs as a background service automatically. You can verify it's running with:
            </p>
            <CodeBlock>ollama list</CodeBlock>
            <p className="text-xs text-muted-foreground mt-2">
              You should see <code className="font-mono bg-foreground/5 px-1 py-0.5 rounded text-foreground">llama3</code> and <code className="font-mono bg-foreground/5 px-1 py-0.5 rounded text-foreground">nomic-embed-text</code> in the list.
            </p>
            <div className="mt-3 p-2 bg-accent/10 border border-accent/20 rounded-md">
              <p className="text-[10px] uppercase tracking-wider text-accent font-bold mb-1">
                Troubleshooting: CORS Errors
              </p>
              <p className="text-xs text-muted-foreground">
                If you see network errors in the browser, you may need to allow cross-origin requests. Restart Ollama with:
              </p>
              <CodeBlock>OLLAMA_ORIGINS="*" ollama serve</CodeBlock>
              <p className="text-xs text-muted-foreground mt-1">
                On Windows, set the environment variable before running Ollama.
              </p>
            </div>
          </Step>

          <Step
            number={4}
            title="Upload a PDF"
            description="Drag and drop or click to upload your document"
          >
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <FileText className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <p>
                  Use the upload area above to select a PDF file. The system will:
                </p>
                <ol className="list-decimal ml-4 mt-2 space-y-1">
                  <li>Extract text from the PDF</li>
                  <li>Split the text into searchable chunks</li>
                  <li>Generate embeddings for each chunk using Ollama</li>
                  <li>Store everything for fast retrieval</li>
                </ol>
                <p className="mt-2">
                  You'll see a progress bar while embeddings are generated. This runs locally on your machine.
                </p>
              </div>
            </div>
          </Step>

          <Step
            number={5}
            title="Ask Questions"
            description="Query your documents using natural language"
          >
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <Search className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <p>
                  Once a document is processed, type your question in the search box. The system will:
                </p>
                <ol className="list-decimal ml-4 mt-2 space-y-1">
                  <li>Convert your question into an embedding</li>
                  <li>Find the most relevant document sections</li>
                  <li>Send the context to Ollama to generate an answer</li>
                  <li>Display the answer along with source chunks</li>
                </ol>
                <p className="mt-2">
                  All processing happens locally — your documents never leave your machine for AI processing.
                </p>
              </div>
            </div>
          </Step>
        </div>

        <div className="mt-6 p-3 bg-secondary rounded-md">
          <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-2">
            System Requirements
          </h4>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• At least 8 GB of RAM (16 GB recommended)</li>
            <li>• ~5 GB free disk space for models</li>
            <li>• macOS, Windows, or Linux</li>
            <li>• A modern web browser</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

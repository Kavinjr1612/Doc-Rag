import { useState, useRef, useEffect, useCallback } from "react";
import {
  Upload, 
  X,
  Sparkles, 
  Settings, 
  Key, 
  Sun, 
  Moon,
  Download,
  Network,
  BookOpen,
  FileText,
  Search,
  MessageSquare,
  Loader2,
  Copy,
  Check,
  Server,
  Globe
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useTheme } from "@/hooks/useTheme";
import {
  checkGroqStatus, checkGeminiStatus, generateAnswerStream, generateAnswer,
  buildRAGPrompt, buildSummaryPrompt, buildFollowUpPrompt, hasRequiredKey,
  hasGeminiApiKey, hasGroqApiKey, type AnswerLength,
} from "@/lib/ai";
import { 
  exportChatAsMarkdown, 
  exportChatAsHTML,
  exportCombinedMarkdown
} from "@/lib/export";
import {
  processDocument, searchChunks, getDocuments, removeDocument,
  getRepresentativePassages, loadPersistedDocuments,
  type LocalDocument, type SearchResult, getFileCategory
} from "@/lib/local-rag";
import { extractKnowledgeGraph, type KnowledgeGraph } from "@/lib/knowledge-graph";
import { ApiKeySetup } from "@/components/ApiKeySetup";
import { Sidebar } from "@/components/Sidebar";
import { PassageCard } from "@/components/PassageCard";
import { FollowUpQuestions } from "@/components/FollowUpQuestions";
import { ChatHistory, type ChatMessage } from "@/components/ChatHistory";
import { KnowledgeGraphSection } from "@/components/KnowledgeGraph";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { PdfSourceViewer } from "@/components/PdfSourceViewer";
import { SettingsModal } from "@/components/SettingsModal";
import { OllamaSetupPage } from "@/components/OllamaSetupPage";
import { DEFAULT_SETTINGS, type RagSettings } from "@/components/SettingsPanel";

export type Category = "document" | "data" | "code" | "all";

interface WorkspaceState {
  chatHistory: ChatMessage[];
  chunks: SearchResult[];
  answer: string;
  currentQuestion: string;
  followUpQuestions: string[];
  summary: string;
  knowledgeGraph: KnowledgeGraph | null;
  activeDocIds: Set<string>;
  query: string;
  isStreaming: boolean;
  isQuerying: boolean;
  queryStage: "searching" | "analyzing" | "generating" | "follow-up" | null;
}

const defaultWorkspace = (): WorkspaceState => ({
  chatHistory: [],
  chunks: [],
  answer: "",
  currentQuestion: "",
  followUpQuestions: [],
  summary: "",
  knowledgeGraph: null,
  activeDocIds: new Set(),
  query: "",
  isStreaming: false,
  isQuerying: false,
  queryStage: null,
});

const MAX_HISTORY_TURNS = 4;

const CATEGORY_SUGGESTIONS = {
  document: [
    "What is this document about?",
    "What are the key findings or conclusions?",
    "Summarize the main sections",
    "What are the most important concepts?",
  ],
  data: [
    "What are the key trends in this data?",
    "Summarize the main columns and metrics",
    "Are there any outliers or anomalies?",
    "Generate a visualization chart for this data",
  ],
  code: [
    "What does this codebase do?",
    "Explain the core logic and architecture",
    "Are there any bugs or optimization opportunities?",
    "How can I integrate this code?",
  ],
  all: [
    "What are the main insights across all my files?",
    "Summarize the key information",
    "Find connections between the documents and data",
    "Explain the core concepts and logic",
  ]
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
      title="Copy to clipboard"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

const Index = () => {
  const [documents, setDocuments] = useState<LocalDocument[]>([]);
  const [openPanel, setOpenPanel] = useState<"api" | "settings" | null>(null);
  
  const workspaceRefs = useRef<Record<Category, WorkspaceState>>((() => {
    const stored = localStorage.getItem("rag_workspace_data");
    const baseMap: Record<Category, WorkspaceState> = {
      document: defaultWorkspace(),
      data: defaultWorkspace(),
      code: defaultWorkspace(),
      all: defaultWorkspace()
    };

    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        Object.keys(parsed).forEach(cat => {
          const c = cat as Category;
          if (baseMap[c]) {
            baseMap[c] = {
              ...baseMap[c],
              ...parsed[c],
              // Re-hydrate Sets
              activeDocIds: new Set(parsed[c].activeDocIds || [])
            };
          }
        });
      } catch (e) {
        console.error("Failed to parse workspace persistence:", e);
      }
    }
    return baseMap;
  })());

  const [activeCategory, setActiveCategory] = useState<Category>(() => {
    return (localStorage.getItem("rag_active_category") as Category) || "all";
  });
  const [selectedCitation, setSelectedCitation] = useState<{chunk: SearchResult, index: number} | null>(null);
  const [viewerSource, setViewerSource] = useState<{ docId: string; page: number; text: string } | null>(null);

  
  // Ref for the content area to handle scrolling
  const [hasSelectedModule, setHasSelectedModule] = useState(() => {
    return localStorage.getItem("rag_has_selected_module") === "true";
  });
  const [pastedCode, setPastedCode] = useState("");
  const [chunks, setChunks] = useState<SearchResult[]>([]);
  const [activeDocIds, setActiveDocIds] = useState<Set<string>>(() => {
    const stored = localStorage.getItem("rag_active_doc_ids");
    return stored ? new Set(JSON.parse(stored)) : new Set();
  });
  const [answer, setAnswer] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [query, setQuery] = useState("");
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [isQuerying, setIsQuerying] = useState(false);
  const [queryStage, setQueryStage] = useState<"searching" | "analyzing" | "generating" | "follow-up" | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [embeddingProgress, setEmbeddingProgress] = useState<{ current: number; total: number } | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [followUpQuestions, setFollowUpQuestions] = useState<string[]>([]);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState("");
  const [knowledgeGraph, setKnowledgeGraph] = useState<KnowledgeGraph | null>(null);

  // Persistence keys
  const STORAGE_KEYS = {
    SETTINGS: "rag_settings",
    CATEGORY: "rag_active_category",
    LANDING: "rag_has_selected_module",
    DOC_IDS: "rag_active_doc_ids",
    WORKSPACES: "rag_workspace_data"
  };

  const [isExtractingGraph, setIsExtractingGraph] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [settings, setSettings] = useState<RagSettings>(() => {
    const stored = localStorage.getItem("rag_settings");
    return stored ? JSON.parse(stored) : DEFAULT_SETTINGS;
  });
  const { theme, toggle: toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<boolean>(false);

  const stripEmojis = (text: string) => {
    return text.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F3FB}-\u{1F3FF}\u{1F170}-\u{1F251}]/gu, '');
  };

  const activeCategoryRef = useRef(activeCategory);
  useEffect(() => {
    activeCategoryRef.current = activeCategory;
  }, [activeCategory]);

  const switchWorkspace = useCallback((newCat: Category) => {
    if (newCat === activeCategory) return;
    abortRef.current = true;
    setIsStreaming(false);

    // Save current active state into ref cache with shallow copies to prevent reference sharing
    workspaceRefs.current[activeCategory] = {
      chatHistory: [...chatHistory],
      chunks: [...chunks],
      answer,
      currentQuestion,
      followUpQuestions: [...followUpQuestions],
      summary,
      knowledgeGraph,
      activeDocIds: new Set(activeDocIds),
      query,
      isStreaming: false, // Don't preserve active streaming state across switches for safety
      isQuerying: false,
      queryStage: null
    };

    // Load incoming state from ref cache
    const next = workspaceRefs.current[newCat];
    setActiveCategory(newCat);
    
    // Explicitly restore EVERYTHING to ensure strict isolation
    setChatHistory(next.chatHistory);
    setChunks(next.chunks);
    setAnswer(next.answer);
    setCurrentQuestion(next.currentQuestion);
    setFollowUpQuestions(next.followUpQuestions);
    setSummary(next.summary);
    setKnowledgeGraph(next.knowledgeGraph);
    setActiveDocIds(next.activeDocIds);
    setQuery(next.query);
    setIsStreaming(next.isStreaming);
    setIsQuerying(next.isQuerying);
    setQueryStage(next.queryStage);
    
    abortRef.current = false;
  }, [activeCategory, chatHistory, chunks, answer, currentQuestion, followUpQuestions, summary, knowledgeGraph, activeDocIds, query]);

  const ensureValidModel = useCallback((currentSettings: RagSettings) => {
    if (currentSettings.model.startsWith("ollama-")) return;
    
    if (!hasRequiredKey(currentSettings.model)) {
      if (hasGeminiApiKey()) {
        setSettings(s => ({ ...s, model: "gemini-2.5-flash" }));
        toast.success("Automatically switched to Gemini 2.5 Flash");
      } else if (hasGroqApiKey()) {
        setSettings(s => ({ ...s, model: "llama-3.1-8b-instant" }));
        toast.success("Automatically switched to Llama 3.1 8B");
      }
    }
  }, []);

  useEffect(() => {
    // Load docs from IndexedDB on startup
    loadPersistedDocuments().then((docs) => {
      setDocuments(docs.length > 0 ? [...docs] : getDocuments());
      if (docs.length > 0) {
        toast.success(`${docs.length} document${docs.length > 1 ? "s" : ""} restored from last session`);
        // Restore active IDs if we have them from localStorage, otherwise select all
        if (activeDocIds.size === 0) {
          setActiveDocIds(new Set(docs.map((d) => d.id)));
        }
      }
    });
    if (hasGroqApiKey() || hasGeminiApiKey()) {
      Promise.all([checkGroqStatus(), checkGeminiStatus()]).then(() => setApiConnected(true));
      ensureValidModel(settings);
    }

    // Hydrate current workspace state on mount
    const initial = workspaceRefs.current[activeCategory];
    setChatHistory(initial.chatHistory || []);
    setChunks(initial.chunks || []);
    setAnswer(initial.answer || "");
    setCurrentQuestion(initial.currentQuestion || "");
    setFollowUpQuestions(initial.followUpQuestions || []);
    setSummary(initial.summary || "");
    setKnowledgeGraph(initial.knowledgeGraph);
    setQuery(initial.query || "");
  }, []);

  // ── Persistence Effects (Sync state to localStorage) ───────────────────────────
  
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CATEGORY, activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.LANDING, String(hasSelectedModule));
  }, [hasSelectedModule]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.DOC_IDS, JSON.stringify(Array.from(activeDocIds)));
  }, [activeDocIds]);

  // Save workspace data periodically
  const saveWorkspaceData = useCallback(() => {
    const dataToSave = { ...workspaceRefs.current };
    Object.keys(dataToSave).forEach(cat => {
      const c = cat as Category;
      if (c === activeCategory) {
        dataToSave[c] = {
          chatHistory: [...chatHistory],
          chunks: [...chunks],
          answer,
          currentQuestion,
          followUpQuestions: [...followUpQuestions],
          summary,
          knowledgeGraph,
          activeDocIds,
          query,
          isStreaming,
          isQuerying,
          queryStage
        };
      }
      dataToSave[c] = {
        ...dataToSave[c],
        activeDocIds: Array.from(dataToSave[c].activeDocIds) as any
      };
    });
    localStorage.setItem(STORAGE_KEYS.WORKSPACES, JSON.stringify(dataToSave));
  }, [activeCategory, chatHistory, chunks, answer, currentQuestion, followUpQuestions, summary, knowledgeGraph, activeDocIds, query, isStreaming, isQuerying, queryStage]);

  useEffect(() => {
    saveWorkspaceData();
  }, [chatHistory, answer, summary, followUpQuestions, chunks, activeDocIds, queryStage, saveWorkspaceData]);

  // Scroll to bottom when streaming new content (only if near bottom)
  useEffect(() => {
    if (isStreaming && contentRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = contentRef.current;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 150;
      if (isAtBottom) {
        contentRef.current.scrollTop = scrollHeight;
      }
    }
  }, [answer, isStreaming]);

  const handleApiKeySet = useCallback(() => {
    Promise.all([checkGroqStatus(), checkGeminiStatus()]).then(() => {
      setApiConnected(true);
      ensureValidModel(settings);
    });
  }, [ensureValidModel, settings]);

  const refreshDocs = useCallback(() => setDocuments([...getDocuments()]), []);

  const handleRecentClick = useCallback((index: number) => {
    const element = document.getElementById(`chat-msg-${index}`);
    if (element && contentRef.current) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleCitationClick = useCallback((sourceIndex: number) => {
    if (chunks[sourceIndex - 1]) {
      setSelectedCitation({ chunk: chunks[sourceIndex - 1], index: sourceIndex });
    }
  }, [chunks]);

  async function uploadFile(file: File) {
    const parsed = getFileCategory(file);
    if (!parsed) {
      toast.error("Unsupported file type");
      return;
    }
    
    if (!settings.model.startsWith("ollama-") && !hasRequiredKey(settings.model)) { 
      toast.error("Please enter a valid API key to work with."); 
      return; 
    }
    
    if (parsed.category !== activeCategory && activeCategory !== "all") {
      switchWorkspace(parsed.category);
    }
    setHasSelectedModule(true);
    
    setIsUploading(true);
    try {
      const doc = await processDocument(file, (current, total) => {
        setEmbeddingProgress({ current, total });
        refreshDocs();
      });
      setEmbeddingProgress(null);
      refreshDocs();
      if (doc.status === "ready") {
        setActiveDocIds((prev) => new Set(prev).add(doc.id));
        toast.success(`"${file.name}" processed — ${doc.chunk_count} sections indexed`);
        // Auto-summarize if enabled
        if (settings.autoSummarize) {
          setIsSummarizing(true);
          setSummary("");
          try {
            const activeArray = Array.from(new Set(activeDocIds).add(doc.id));
            const passages = getRepresentativePassages(activeArray, 8);
            if (passages.length > 0) {
              const summaryPrompt = buildSummaryPrompt(passages.join("\n\n---\n\n"), settings.answerLength as AnswerLength, activeCategory);
              const maxSummaryTokens = settings.answerLength === "short" ? 220 : settings.answerLength === "detailed" ? 768 : 450;
              let streamedSummary = "";
              for await (const chunk of generateAnswerStream(summaryPrompt, settings.model, settings.temperature, maxSummaryTokens)) {
                streamedSummary += chunk;
                setSummary(stripEmojis(streamedSummary));
              }
              toast.success("Summary generated automatically");
            }
          } catch (err: any) {
            toast.error(err?.message || "Auto-summary failed");
          } finally { setIsSummarizing(false); }
        }
      } else {
        toast.error(`Processing failed: ${doc.error_message}`);
      }
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  }

  async function handleRemoveDoc(docId: string) {
    await removeDocument(docId);
    setActiveDocIds((prev) => {
      const next = new Set(prev);
      next.delete(docId);
      return next;
    });
    refreshDocs();
    toast.success("Document removed");
  }

  function handleToggleDocActive(docId: string) {
    setActiveDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }

  async function handleQuery(overrideQuery?: string) {
    const q = (overrideQuery ?? query).trim();
    if (!q || isQuerying) return;
    
    if (!settings.model.startsWith("ollama-") && !hasRequiredKey(settings.model)) { 
      toast.error("Please enter a valid API key to work with."); 
      return; 
    }
    
    const currentCategoryDocs = activeCategory === "all" ? documents : documents.filter(d => d.category === activeCategory);
    const validActiveIds = Array.from(activeDocIds).filter(id => currentCategoryDocs.some(d => d.id === id));
    
    if (validActiveIds.length === 0 && currentCategoryDocs.some((d) => d.status === "ready")) {
      toast.error("Please select at least one document from this tab to search.");
      return;
    }

    abortRef.current = false;
    setIsQuerying(true);
    setIsStreaming(false);
    setChunks([]);
    setAnswer("");
    setCurrentQuestion(q);
    setQuery("");
    setFollowUpQuestions([]);
    setQueryStage("searching");

    const originatingCategory = activeCategory;

    try {
      const isOllama = settings.model.startsWith("ollama-");
      const activeArray = validActiveIds.length > 0 ? validActiveIds : undefined;
      const baseTopK = originatingCategory === "data" ? (isOllama ? 8 : 20) : settings.topK;
      const effectiveTopK = isOllama ? Math.min(baseTopK, 3) : baseTopK;
      let matchedChunks = await searchChunks(q, effectiveTopK, settings.threshold, activeArray);
      
      if (matchedChunks.length === 0) {
        matchedChunks = await searchChunks(q, effectiveTopK, -1, activeArray);
      }

      if (originatingCategory !== activeCategoryRef.current) {
        setIsQuerying(false);
        setIsStreaming(false);
        return;
      }

      if (matchedChunks.length === 0) {
        setAnswer("No relevant document sections found for your query.");
        setQueryStage(null);
        setIsQuerying(false);
        return;
      }
      setChunks(matchedChunks.slice(0, 5));
      setQueryStage("analyzing");

      const context = matchedChunks.map((c) => c.content).join("\n\n---\n\n");
      const recentHistory = chatHistory.slice(-MAX_HISTORY_TURNS * 2);
      const prompt = buildRAGPrompt(matchedChunks, q, recentHistory, settings.answerLength as AnswerLength, originatingCategory);

      if (originatingCategory !== activeCategoryRef.current) {
        setIsQuerying(false);
        setIsStreaming(false);
        return;
      }
      setQueryStage("generating");
      setIsStreaming(true);

      // Stream the answer word-by-word
      const maxAnswerTokens = settings.answerLength === "short" ? 200 : settings.answerLength === "detailed" ? 768 : 450;
      let fullAnswer = "";
      for await (const chunk of generateAnswerStream(prompt, settings.model, settings.temperature, maxAnswerTokens)) {
        if (abortRef.current || originatingCategory !== activeCategoryRef.current) break;
        fullAnswer += chunk;
        setAnswer(fullAnswer);
      }
      
      if (originatingCategory !== activeCategoryRef.current) {
        setIsStreaming(false);
        setIsQuerying(false);
        setQueryStage(null);
        return;
      }
      
      setIsStreaming(false);
      const cleanAnswer = stripEmojis(fullAnswer);
      setAnswer(cleanAnswer);
      
      setChatHistory((prev) => [
        ...prev,
        { role: "user", content: q },
        { role: "assistant", content: cleanAnswer },
      ]);

      if (settings.model.startsWith("ollama-")) {
        // Avoid queuing a second slow Ollama call after streaming the answer
        setFollowUpQuestions(CATEGORY_SUGGESTIONS[originatingCategory].slice(0, 3));
        if (originatingCategory === activeCategoryRef.current) {
          setQueryStage(null);
          setIsQuerying(false);
        }
      } else {
        setQueryStage("follow-up");
        try {
          const followUpRaw = await generateAnswer(
            buildFollowUpPrompt(context, q, fullAnswer),
            settings.model,
            settings.temperature
          );
          
          if (originatingCategory !== activeCategoryRef.current) return;
          
          const questions = followUpRaw
            .split("\n")
            .map((l) => l.replace(/^\d+[.)]\s*/, "").replace(/^[-*•]\s*/, "").trim())
            .filter((l) => l.length > 6 && (l.endsWith("?") || l.length < 100))
            .slice(0, 3);
          
          if (questions.length > 0) {
            setFollowUpQuestions(questions);
          } else {
            const fallbacks = CATEGORY_SUGGESTIONS[originatingCategory].slice(0, 3);
            setFollowUpQuestions(fallbacks);
          }
        } catch (err) {
          console.error("Follow-up generation failed:", err);
          const fallbacks = CATEGORY_SUGGESTIONS[originatingCategory].slice(0, 3);
          setFollowUpQuestions(fallbacks);
        } finally {
          if (originatingCategory === activeCategoryRef.current) {
            setQueryStage(null);
            setIsQuerying(false);
          }
        }
      }
    } catch (err: any) {
      if (originatingCategory === activeCategoryRef.current) {
        toast.error(err.message || "Query failed");
      }
    } finally {
      if (originatingCategory === activeCategoryRef.current) {
        setIsQuerying(false);
        setIsStreaming(false);
        setQueryStage(null);
      }
    }
  }

  function handleFollowUp(question: string) {
    setQuery(question);
    handleQuery(question);
  }

  async function handleSummarize() {
    if (!settings.model.startsWith("ollama-") && !hasRequiredKey(settings.model)) {
      toast.error("Please enter a valid API key to work with Summarization.");
      return;
    }
    if (isSummarizing) return;
    
    const originatingCategory = activeCategoryRef.current;
    setIsSummarizing(true);
    setSummary("");
    try {
      const currentCategoryDocs = documents.filter(d => originatingCategory === "all" || d.category === originatingCategory);
      const validActiveIds = Array.from(activeDocIds).filter(id => currentCategoryDocs.some(d => d.id === id));
      if (validActiveIds.length === 0) {
        toast.error("Please select at least one document to summarize.");
        setIsSummarizing(false);
        return;
      }
      const isOllama = settings.model.startsWith("ollama-");
      const summaryCount = isOllama
        ? (originatingCategory === "data" || originatingCategory === "code" || originatingCategory === "all" ? 6 : 4)
        : (originatingCategory === "data" || originatingCategory === "code" || originatingCategory === "all" ? 15 : 8);
      const passages = getRepresentativePassages(validActiveIds, summaryCount);
      if (passages.length === 0) { 
        toast.error("No documents to summarize."); 
        setIsSummarizing(false);
        return; 
      }
      const summaryPrompt = buildSummaryPrompt(passages.join("\n\n---\n\n"), settings.answerLength as AnswerLength, originatingCategory);
      const maxSummaryTokens = settings.answerLength === "short" ? 220 : settings.answerLength === "detailed" ? 768 : 450;
      let fullSummary = "";
      for await (const chunk of generateAnswerStream(summaryPrompt, settings.model, settings.temperature, maxSummaryTokens)) {
        if (originatingCategory !== activeCategoryRef.current) break;
        fullSummary += chunk;
        setSummary(stripEmojis(fullSummary));
      }
    } catch (err: any) {
      if (originatingCategory === activeCategoryRef.current) {
        toast.error(err.message || "Summary failed");
      }
    } finally {
      if (originatingCategory === activeCategoryRef.current) {
        setIsSummarizing(false);
      }
    }
  }

  function handleNewConversation() {
    abortRef.current = true;
    setChatHistory([]);
    setChunks([]);
    setAnswer("");
    setCurrentQuestion("");
    setFollowUpQuestions([]);
    setSummary("");
    setQuery("");
    setKnowledgeGraph(null);
    setIsStreaming(false);
    setIsQuerying(false);
    setQueryStage(null);
    
    // Clear the isolated cache for this category too
    workspaceRefs.current[activeCategory] = defaultWorkspace();
    workspaceRefs.current[activeCategory].activeDocIds = activeDocIds; // Preserve document selection
  }

  function handleExportChat() {
    const filename = window.prompt("Enter a name for your research report:", `research-report-${new Date().toISOString().slice(0, 10)}`);
    if (filename === null) return; // Cancelled

    // Sync current workspace before export
    workspaceRefs.current[activeCategory] = {
      chatHistory: [...chatHistory],
      chunks: [...chunks],
      answer,
      currentQuestion,
      followUpQuestions: [...followUpQuestions],
      summary,
      knowledgeGraph,
      activeDocIds,
      query,
      isStreaming,
      isQuerying,
      queryStage
    };

    exportCombinedMarkdown(workspaceRefs.current, filename);
    toast.success("Consolidated research report downloaded");
  }

  function handleExportSession() {
    const filename = window.prompt("Enter a name for your session save:", `session-${new Date().toISOString().slice(0, 10)}`);
    if (filename === null) return; // Cancelled

    // Session-based export (with hidden metadata for restoration)
    const workspaceData = { ...workspaceRefs.current };
    workspaceData[activeCategory] = {
      chatHistory: [...chatHistory],
      chunks: [...chunks],
      answer,
      currentQuestion,
      followUpQuestions: [...followUpQuestions],
      summary,
      knowledgeGraph,
      activeDocIds,
      query,
      isStreaming,
      isQuerying,
      queryStage
    };

    const serializedData: any = JSON.parse(JSON.stringify(workspaceData, (key, value) => {
      if (value instanceof Set) return Array.from(value);
      return value;
    }));

    const sessionState = {
      workspaces: serializedData,
      activeCategory,
      activeDocIds: Array.from(activeDocIds),
      settings,
      hasSelectedModule: true
    };

    exportChatAsMarkdown(
      chatHistory, 
      docNames, 
      currentQuestion, 
      answer, 
      summary, 
      sessionState,
      filename
    );
    toast.success("Session saved successfully");
  }

  const sessionInputRef = useRef<HTMLInputElement>(null);

  async function handleImportSession(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const match = text.match(/<!-- DOCRAG_SESSION_DATA_V1: (.*) -->/);
      if (!match) {
        toast.error("Invalid session file or no metadata found.");
        return;
      }

      const decoded = decodeURIComponent(escape(atob(match[1])));
      const session = JSON.parse(decoded);

      // Hydrate workspaces ref
      const workspaces = session.workspaces;
      Object.keys(workspaces).forEach(cat => {
        if (workspaces[cat].activeDocIds) {
          workspaces[cat].activeDocIds = new Set(workspaces[cat].activeDocIds);
        }
      });
      workspaceRefs.current = workspaces;

      // Hydrate active workspace state
      const next = workspaceRefs.current[session.activeCategory as Category];
      setActiveCategory(session.activeCategory);
      setChatHistory(next.chatHistory);
      setChunks(next.chunks);
      setAnswer(next.answer);
      setCurrentQuestion(next.currentQuestion);
      setFollowUpQuestions(next.followUpQuestions);
      setSummary(next.summary);
      setKnowledgeGraph(next.knowledgeGraph);
      setActiveDocIds(next.activeDocIds);
      setQuery(next.query);
      
      setSettings(session.settings);
      setHasSelectedModule(session.hasSelectedModule);

      toast.success("Session restored successfully!");
    } catch (err) {
      console.error("Import failed:", err);
      toast.error("Failed to restore session. Ensure the file is not corrupted.");
    } finally {
      if (sessionInputRef.current) sessionInputRef.current.value = "";
    }
  }

  async function handleExtractGraph() {
    if (!settings.model.startsWith("ollama-") && !hasRequiredKey(settings.model)) {
      toast.error("Please enter a valid API key to work with Knowledge Graph.");
      return;
    }
    if (isExtractingGraph) return;
    setIsExtractingGraph(true);
    try {
      const currentCategoryDocs = documents.filter(d => activeCategory === "all" || d.category === activeCategory);
      const validActiveIds = Array.from(activeDocIds).filter(id => currentCategoryDocs.some(d => d.id === id));
      const activeArray = validActiveIds.length > 0 ? validActiveIds : undefined;
      setKnowledgeGraph(await extractKnowledgeGraph(activeArray, settings.model, settings.temperature));
    } catch (err: any) {
      toast.error(err.message || "Graph extraction failed");
    } finally {
      setIsExtractingGraph(false);
    }
  }

  function handleConceptClick(label: string) {
    const q = `Explain ${label}`;
    setQuery(q);
    handleQuery(q);
  }



  const currentCategoryDocs = documents.filter(d => activeCategory === "all" || d.category === activeCategory);
  const readyDocs = currentCategoryDocs.filter((d) => d.status === "ready");
  const hasDocuments = currentCategoryDocs.length > 0;
  const multipleDocuments = readyDocs.length > 1;
  const hasResults = !!(answer || summary || chunks.length || knowledgeGraph);
  const docNames = readyDocs.map((d) => d.filename.replace(/\.pdf$/i, "")).join(", ");

  const queryStageLabel = {
    searching: "Searching documents…",
    analyzing: "Analyzing passages…",
    generating: "Generating answer…",
    "follow-up": "Finding related questions…",
  };

  // ── True Full-Screen Landing Page ──
  if (!hasSelectedModule && !isUploading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-background p-6">
        <div className="relative z-10 flex flex-col items-center max-w-2xl w-full fade-in zoom-in-95 animate-in duration-500">
          
          <div className="flex items-center gap-4 mb-10">
            <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center shadow-sm">
              <BookOpen className="h-8 w-8" />
            </div>
            <h1 className="text-5xl font-bold tracking-tight text-foreground">DocRAG</h1>
          </div>
          
          <div className="w-full bg-card rounded-full h-14 border border-border flex items-center px-6 mb-12 shadow-sm relative overflow-hidden">
            <Search className="h-5 w-5 text-muted-foreground mr-3" />
            <span className="text-muted-foreground/60 text-base">Select a workspace below to start researching...</span>
            <div className="absolute right-2 top-2 bottom-2 bg-muted/50 rounded-full px-4 flex items-center">
              <Sparkles className="h-4 w-4 text-primary mr-2" />
              <span className="text-xs font-semibold text-primary">AI Ready</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-8 md:gap-14">
            <div onClick={() => { switchWorkspace("document"); setHasSelectedModule(true); }} className="flex flex-col items-center gap-3 cursor-pointer group">
              <div className="h-16 w-16 bg-muted/50 rounded-full flex items-center justify-center group-hover:bg-blue-500/10 transition-colors shadow-sm ring-1 ring-border group-hover:ring-blue-500/50">
                <FileText className="h-7 w-7 text-muted-foreground group-hover:text-blue-500 transition-colors" />
              </div>
              <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">Docs</span>
            </div>

            <div onClick={() => { switchWorkspace("data"); setHasSelectedModule(true); }} className="flex flex-col items-center gap-3 cursor-pointer group">
              <div className="h-16 w-16 bg-muted/50 rounded-full flex items-center justify-center group-hover:bg-emerald-500/10 transition-colors shadow-sm ring-1 ring-border group-hover:ring-emerald-500/50">
                <Network className="h-7 w-7 text-muted-foreground group-hover:text-emerald-500 transition-colors" />
              </div>
              <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">Data</span>
            </div>

            <div onClick={() => { switchWorkspace("code"); setHasSelectedModule(true); }} className="flex flex-col items-center gap-3 cursor-pointer group">
              <div className="h-16 w-16 bg-muted/50 rounded-full flex items-center justify-center group-hover:bg-purple-500/10 transition-colors shadow-sm ring-1 ring-border group-hover:ring-purple-500/50">
                <Sparkles className="h-7 w-7 text-muted-foreground group-hover:text-purple-500 transition-colors" />
              </div>
              <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">Code</span>
            </div>

            <div onClick={() => { switchWorkspace("all"); setHasSelectedModule(true); }} className="flex flex-col items-center gap-3 cursor-pointer group">
              <div className="h-16 w-16 bg-muted/50 rounded-full flex items-center justify-center group-hover:bg-amber-500/10 transition-colors shadow-sm ring-1 ring-border group-hover:ring-amber-500/50">
                <Network className="h-7 w-7 text-muted-foreground group-hover:text-amber-500 transition-colors" />
              </div>
              <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">All</span>
            </div>
          </div>

          {/* Local AI prompt removed per user request */}

        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/5 via-background to-background">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={activeCategory === "document" ? ".pdf,.txt,.md,.docx" : activeCategory === "data" ? ".csv,.xlsx,.xls" : activeCategory === "all" ? ".pdf,.txt,.md,.docx,.csv,.xlsx,.xls,.ts,.tsx,.js,.jsx,.py,.json,.java,.cpp,.c,.go,.html,.css,.rs,.rb" : ".ts,.tsx,.js,.jsx,.py,.json,.java,.cpp,.c,.go,.html,.css,.rs,.rb"}
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={sessionInputRef}
        type="file"
        accept=".md"
        className="hidden"
        onChange={handleImportSession}
      />

      {/* ── Sidebar ──────────────────────────────────────────────── */}
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          documents={documents}
          chatHistory={chatHistory}
          onNewChat={handleNewConversation}
          onRemoveDoc={handleRemoveDoc}
          onUploadClick={() => fileInputRef.current?.click()}
          isUploading={isUploading}
          activeDocIds={activeDocIds}
          onToggleDocActive={handleToggleDocActive}
          activeCategory={activeCategory}
          onCategoryChange={(cat) => { switchWorkspace(cat as Category); setHasSelectedModule(true); }}
          onGoHome={() => setHasSelectedModule(false)}
          onRecentClick={handleRecentClick}
          onImportSession={() => sessionInputRef.current?.click()}
          onExportSession={handleExportSession}
        />

      {/* ── Main area ─────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* ── Top header ──────────────────────────────────────────── */}
        <header className="h-14 border-b border-border/50 bg-background/60 backdrop-blur-2xl flex items-center px-5 gap-4 flex-shrink-0 relative z-50 shadow-sm">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="p-1.5 bg-primary/10 rounded-lg">
               <BookOpen className="h-4 w-4 text-primary flex-shrink-0" />
            </div>
            <h1 className="text-sm font-semibold text-foreground truncate">
              {readyDocs.length > 0
                ? docNames
                : "Document Research Assistant"}
            </h1>
            {readyDocs.length > 0 && (
              <span className="text-xs bg-primary/10 text-primary rounded-full px-2 py-0.5 flex-shrink-0">
                {readyDocs.length} doc{readyDocs.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* Header action buttons */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
            {readyDocs.length > 0 && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSummarize}
                  disabled={isSummarizing}
                  className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  {isSummarizing
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Sparkles className="h-3.5 w-3.5" />}
                  Summarize
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleExtractGraph}
                  disabled={isExtractingGraph}
                  className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  {isExtractingGraph
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Network className="h-3.5 w-3.5" />}
                  Knowledge Graph
                </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleExportChat}
                    className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-primary/5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Report
                  </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              title={theme === "dark" ? "Switch to Light" : "Switch to Dark"}
            >
              {theme === "dark"
                ? <Sun className="h-3.5 w-3.5" />
                : <Moon className="h-3.5 w-3.5" />}
            </Button>
            {/* API button */}
            <button onClick={() => setOpenPanel("api")}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-all">
              <Key className="h-3.5 w-3.5" />
              API
            </button>
            {/* Settings button */}
            <button onClick={() => setOpenPanel("settings")}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-all">
              <Settings className="h-3.5 w-3.5" />
              Settings
            </button>
          </div>
        </header>

        {/* ── Scrollable content ───────────────────────────────────── */}
        <main
          ref={contentRef}
          className="flex-1 flex flex-col overflow-y-auto relative z-10"
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          <div key={activeCategory} className="flex flex-col animate-in fade-in duration-300 ease-in-out pb-8">
          {/* ── Embedding progress ── */}
          {embeddingProgress && (
            <div className="mx-6 mt-6 flex items-center gap-3 p-4 border border-primary/30 bg-primary/5 rounded-xl">
              <Loader2 className="h-5 w-5 animate-spin text-primary flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">Processing document sections</p>
                <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                  {embeddingProgress.current} / {embeddingProgress.total} sections embedded in browser
                </p>
                <div className="w-full bg-muted rounded-full h-1.5 mt-2">
                  <div
                    className="bg-primary h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${(embeddingProgress.current / embeddingProgress.total) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── No active category docs: upload zone ── */}
          {(hasSelectedModule || documents.length > 0) && !hasDocuments && !isUploading && (
            <div className="flex flex-col items-center justify-center h-full min-h-[400px] px-6 py-12 gap-6 w-full max-w-2xl mx-auto">
              <div
                className={`w-full max-w-lg border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200 ${
                  isDragOver
                    ? "border-primary bg-primary/5 scale-[1.01]"
                    : "border-border hover:border-primary/40 hover:bg-card"
                }`}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Upload className="h-7 w-7 text-primary" />
                </div>
                <p className="text-base font-semibold text-foreground mb-1.5">
                  Drop your {activeCategory === "document" ? "document" : activeCategory === "data" ? "spreadsheet" : activeCategory === "code" ? "code file" : "file"} here
                </p>
                <p className="text-sm text-muted-foreground mb-4">
                  or <span className="text-primary font-medium underline underline-offset-2 cursor-pointer">browse</span> to upload
                </p>
                <p className="text-xs text-muted-foreground">
                  {activeCategory === "document" && "Upload PDF, DOCX, TXT, or MD files — ask questions, summarize, build knowledge graphs"}
                  {activeCategory === "data" && "Upload CSV or XLSX spreadsheets — analyze data dynamically"}
                  {activeCategory === "code" && "Upload programming scripts (TS, PY, JS, etc.) — debug codebase"}
                  {activeCategory === "all" && "Upload any document, dataset, or code file to analyze its contents"}
                </p>
              </div>

              {activeCategory === "code" && (
                <div className="w-full max-w-lg flex flex-col gap-6 fade-in animate-in duration-500">
                  <div className="w-full flex items-center gap-4">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-xs text-muted-foreground font-semibold uppercase tracking-widest">or paste code manually</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                  <div className="w-full bg-card border border-border shadow-sm rounded-2xl p-4 flex flex-col gap-3 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <textarea
                      value={pastedCode}
                      onChange={(e) => setPastedCode(e.target.value)}
                      placeholder="Paste your code snippet here..."
                      className="w-full h-32 bg-transparent resize-none outline-none text-sm text-foreground font-mono placeholder:text-muted-foreground/40 placeholder:font-sans"
                    />
                    <div className="flex justify-end">
                      <Button 
                        size="sm"
                        onClick={() => {
                          if (!pastedCode.trim()) return;
                          const blob = new Blob([pastedCode], { type: "text/plain" });
                          const file = new File([blob], `snippet_${Date.now()}.ts`, { type: "text/plain" });
                          uploadFile(file);
                          setPastedCode("");
                        }}
                      >
                        Ingest Snippet
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Has docs, no results yet: suggestion chips ── */}
          {readyDocs.length > 0 && chatHistory.length === 0 && !answer && !isQuerying && (
            <div className="flex flex-col items-center justify-center h-full min-h-[300px] px-6 py-10 gap-6">
              <div className="text-center space-y-1">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-3">
                  <MessageSquare className="h-5 w-5 text-primary" />
                </div>
                <p className="text-sm font-semibold text-foreground">
                  Ready to answer questions
                </p>
                <p className="text-xs text-muted-foreground">
                  Ask anything about {multipleDocuments ? "your documents" : `"${docNames}"`}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                {(CATEGORY_SUGGESTIONS[activeCategory] || CATEGORY_SUGGESTIONS.document).map((s) => (
                  <button
                    key={s}
                    onClick={() => { setQuery(s); handleQuery(s); }}
                    className="text-left px-4 py-3 rounded-xl border border-border bg-card hover:bg-accent hover:border-primary/30 transition-all text-xs text-muted-foreground hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Query in progress (searching / analyzing) ── */}
          {isQuerying && !isStreaming && (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground font-mono">
                {queryStage ? queryStageLabel[queryStage] : "Processing…"}
              </p>
            </div>
          )}

          {/* ── Results ── */}
          <div className="max-w-3xl mx-auto px-6 py-6 space-y-8">

            {/* Chat history (older turns) */}
            {chatHistory.length > 0 && (
              <ChatHistory 
                messages={(isQuerying || isStreaming) ? chatHistory : chatHistory.slice(0, chatHistory.length > 1 ? -2 : 0)} 
                onCitationClick={handleCitationClick} 
              />
            )}

            {/* Summary */}
            {summary && (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    Document Summary
                  </h2>
                  <CopyButton text={summary} />
                </div>
                <div className="bg-card border border-border rounded-xl p-6">
                  <MarkdownRenderer content={summary} onCitationClick={handleCitationClick} />
                </div>
              </section>
            )}

            {/* Knowledge graph */}
            {readyDocs.length > 0 && knowledgeGraph && (
              <KnowledgeGraphSection
                graph={knowledgeGraph}
                isExtracting={isExtractingGraph}
                onExtract={handleExtractGraph}
                onConceptClick={handleConceptClick}
                hasDocuments={readyDocs.length > 0}
              />
            )}

            {/* Answer — streams in live */}
            {(answer || isStreaming || isQuerying) && (
              <section className="animate-in fade-in slide-in-from-bottom-6 duration-700">
                {currentQuestion && (
                  <div className="flex flex-col items-end mb-6">
                    <div className="max-w-[85%] bg-muted/60 dark:bg-muted/30 text-foreground px-6 py-4 rounded-2xl border border-border/40">
                      <div className="text-[15px] font-medium leading-relaxed tracking-tight">
                        {currentQuestion}
                      </div>
                    </div>
                  </div>
                )}
                
                <div className="flex items-center justify-between mb-4 min-h-[1.5rem]">
                  <div className="flex items-center gap-2">
                    {isStreaming && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                        <span className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-pulse" />
                        Generating…
                      </span>
                    )}
                  </div>
                  {answer && !isStreaming && <CopyButton text={answer} />}
                </div>
                
                <div className="font-serif-gen prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-headings:mb-4">
                  {answer ? (
                    <MarkdownRenderer 
                      content={stripEmojis(answer)} 
                      isStreaming={isStreaming} 
                      onCitationClick={handleCitationClick} 
                    />
                  ) : (
                    <div className="flex gap-1 items-center py-2">
                      <span className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce [animation-delay:300ms]" />
                    </div>
                  )}
                </div>
                {/* Source Passages Gallery */}
                {chunks.length > 0 && !isStreaming && (
                  <div className="mt-8 pt-8 border-t border-border/40 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-2">
                       <FileText className="h-3.5 w-3.5" />
                       Source Passages
                    </h2>
                    <div className="grid grid-cols-1 gap-6">
                      {chunks.map((chunk, idx) => (
                        <PassageCard
                          key={chunk.id}
                          chunk={chunk}
                          index={idx}
                          isFirst={idx === 0}
                          query={currentQuestion || ""}
                          showDocName={multipleDocuments}
                          onOpenViewer={(docId, page, text) => setViewerSource({ docId, page, text })}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Follow-up questions — inline below the answer or summary */}
            {(followUpQuestions.length > 0 || queryStage === "follow-up") && !isStreaming && (
              <div className="mt-4 pt-4 border-t border-border/40">
                {followUpQuestions.length > 0 ? (
                  <FollowUpQuestions questions={followUpQuestions} onSelect={handleFollowUp} />
                ) : (
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground animate-pulse">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Generating related questions...
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </main>

        {/* ── Bottom input bar ─────────────────────────────────────── */}
        {readyDocs.length > 0 && (
          <div className="border-t border-border/50 bg-background/70 backdrop-blur-2xl px-5 py-4 flex-shrink-0 relative z-30 shadow-[0_-4px_24px_-12px_rgba(0,0,0,0.1)]">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-end gap-3 bg-background/90 border border-border/80 shadow-sm rounded-2xl px-5 py-3 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0 mb-1" />
                <textarea
                  className="flex-1 bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground outline-none resize-none min-h-[22px] max-h-[200px] leading-relaxed py-0.5 custom-scrollbar"
                  placeholder={
                    multipleDocuments
                      ? "Ask anything about your documents…"
                      : `Ask anything about "${docNames}"…`
                  }
                  rows={1}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${e.target.scrollHeight}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleQuery();
                      // Reset height
                      setTimeout(() => {
                         if (e.target instanceof HTMLTextAreaElement) {
                             e.target.style.height = 'auto';
                         }
                      }, 10);
                    }
                  }}
                  disabled={isQuerying && !isStreaming}
                />
                <button
                  onClick={() => handleQuery()}
                  disabled={(isQuerying && !isStreaming) || !query.trim()}
                  className="h-9 w-9 mb-0.5 rounded-xl bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40 hover:bg-primary/90 transition-all hover:scale-105 active:scale-95 flex-shrink-0 shadow-sm"
                >
                  {isQuerying && !isStreaming
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <Search className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground text-center mt-2">
                AI can make mistakes — verify important information from the source document
              </p>
            </div>
          </div>
        )}
      </div>
      {/* ── Settings / API modal (rendered at root to avoid z-index clipping) ── */}
      <SettingsModal
        settings={settings}
        onChange={setSettings}
        onKeySet={handleApiKeySet}
        openPanel={openPanel}
        onClose={() => setOpenPanel(null)}
        onOpenWizard={() => { setOpenPanel(null); setShowSetupWizard(true); }}
      />

      {/* ── Source Peek Modal ────────────────────────────────────── */}
      {selectedCitation && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/40 backdrop-blur-md animate-in fade-in duration-200">
          <div 
            className="absolute inset-0" 
            onClick={() => setSelectedCitation(null)} 
          />
          <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-4 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Source Passage {selectedCitation.index}</h3>
              </div>
              <button 
                onClick={() => setSelectedCitation(null)}
                className="p-1 hover:bg-accent rounded-md transition-colors"
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto custom-scrollbar">
              <PassageCard 
                chunk={selectedCitation.chunk} 
                index={selectedCitation.index - 1} 
                query={currentQuestion || ""} 
                showDocName={true}
                onOpenViewer={(docId, page, text) => {
                  setSelectedCitation(null);
                  setViewerSource({ docId, page, text });
                }}
              />
            </div>
            <div className="p-4 bg-muted/10 border-t border-border flex justify-between items-center">
              <span className="text-[10px] text-muted-foreground italic">Click the preview or icon to open full document</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setSelectedCitation(null)}>Close</Button>
                <Button size="sm" onClick={() => {
                  setViewerSource({ 
                    docId: selectedCitation.chunk.document_id, 
                    page: selectedCitation.chunk.page || 1, 
                    text: selectedCitation.chunk.content 
                  });
                  setSelectedCitation(null);
                }}>
                  Open in Viewer
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSetupWizard && (
        <OllamaSetupPage
          onClose={() => setShowSetupWizard(false)}
          onConnected={(detectedModelId) => {
            if (detectedModelId) {
              setSettings((s) => ({ ...s, model: detectedModelId }));
            }
          }}
        />
      )}

      {viewerSource && (
        <PdfSourceViewer
          docId={viewerSource.docId}
          pageNumber={viewerSource.page}
          highlightText={viewerSource.text}
          onClose={() => setViewerSource(null)}
        />
      )}
    </div>
  );
};

export default Index;

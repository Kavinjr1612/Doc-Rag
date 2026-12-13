import React from "react";
import {
  PanelLeftClose, PanelLeftOpen, Plus, Upload, FileText,
  CheckCircle, Loader2, AlertCircle, Trash2, BookOpen,
  MessageSquare, CheckSquare, Square, Eye, FileSpreadsheet, FileCode2, File, X, Search, Download
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { LocalDocument } from "@/lib/local-rag";
import type { ChatMessage } from "./ChatHistory";

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  documents: LocalDocument[];
  chatHistory: ChatMessage[];
  onNewChat: () => void;
  onRemoveDoc: (docId: string) => void;
  onUploadClick: () => void;
  isUploading: boolean;
  activeDocIds: Set<string>;
  onToggleDocActive: (docId: string) => void;
  activeCategory: "document" | "data" | "code" | "all";
  onCategoryChange: (cat: "document" | "data" | "code" | "all") => void;
  onGoHome: () => void;
  onRecentClick: (index: number) => void;
  onImportSession: () => void;
  onExportSession: () => void;
}

function getFileIcon(filename: string, className = "h-4 w-4 text-muted-foreground", overrideColor = false) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['pdf'].includes(ext)) return <FileText className={cn(className, !overrideColor && "text-red-500")} />;
  if (['csv', 'xlsx', 'xls'].includes(ext)) return <FileSpreadsheet className={cn(className, !overrideColor && "text-emerald-500")} />;
  if (['ts', 'tsx', 'js', 'jsx', 'py', 'json', 'java', 'cpp', 'c', 'go', 'html', 'css', 'rs', 'rb'].includes(ext)) return <FileCode2 className={cn(className, !overrideColor && "text-blue-500")} />;
  return <File className={className} />;
}

function DocStatusIcon({ status, filename }: { status: string, filename: string }) {
  switch (status) {
    case "processing":
    case "embedding":
      return <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground flex-shrink-0" />;
    case "error":
      return <AlertCircle className="h-3.5 w-3.5 text-destructive flex-shrink-0" />;
    default:
      return getFileIcon(filename, "h-3.5 w-3.5 flex-shrink-0");
  }
}

interface SidebarBtnProps {
  icon: React.ReactNode;
  label: string;
  collapsed: boolean;
  onClick: () => void;
  variant?: "default" | "primary";
  disabled?: boolean;
}

function SidebarBtn({ icon, label, collapsed, onClick, variant = "default", disabled = false }: SidebarBtnProps) {
  const base = "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  if (collapsed) {
    return (
      <button
        onClick={onClick}
        disabled={disabled}
        title={label}
        className={cn(
          base, "p-2 rounded-lg",
          variant === "primary"
            ? "bg-primary/10 text-primary hover:bg-primary/20"
            : "text-muted-foreground hover:text-foreground hover:bg-accent",
        )}
      >
        {icon}
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        base, "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm",
        variant === "primary"
          ? "bg-primary/10 text-primary hover:bg-primary/15 font-medium"
          : "text-muted-foreground hover:text-foreground hover:bg-accent",
      )}
    >
      <span className="flex-shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

export function Sidebar({
  isCollapsed, onToggleCollapse, documents, chatHistory,
  onNewChat, onRemoveDoc, onUploadClick, isUploading,
  activeDocIds,
  onToggleDocActive,
  activeCategory,
  onCategoryChange,
  onGoHome,
  onRecentClick,
  onImportSession,
  onExportSession,
}: SidebarProps) {
  const [mounted, setMounted] = React.useState(false);
  const [peekDoc, setPeekDoc] = React.useState<LocalDocument | null>(null);
  const [historySearch, setHistorySearch] = React.useState("");
  
  const recentQueries = chatHistory
    .map((m, originalIdx) => ({ content: m.content, role: m.role, originalIdx }))
    .filter((m) => m.role === "user")
    .filter((m) => !historySearch || m.content.toLowerCase().includes(historySearch.toLowerCase()))
    .slice(historySearch ? undefined : -10)
    .reverse();

  return (
    <aside
      className={cn(
        "flex flex-col h-full border-r border-border/50 bg-background/60 backdrop-blur-2xl flex-shrink-0 relative z-20",
        "transition-[width] duration-200 ease-in-out overflow-hidden shadow-[4px_0_24px_-12px_rgba(0,0,0,0.1)]",
        isCollapsed ? "w-[58px]" : "w-[260px]",
      )}
    >
      {/* ── Logo + toggle ──────────────────────────────────────── */}
      <div
        className={cn(
          "flex items-center h-14 border-b border-border flex-shrink-0 px-3 gap-2",
          isCollapsed ? "justify-center" : "justify-between",
        )}
      >
        <div 
          className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          onClick={onGoHome}
          title="Return to Home"
        >
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 group-hover:bg-primary/80 transition-colors shadow-sm">
            <BookOpen className="h-3.5 w-3.5 text-primary-foreground" />
          </div>
          {!isCollapsed && (
            <span className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">DocRAG</span>
          )}
        </div>
        {!isCollapsed && (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex-shrink-0"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ── Action buttons ─────────────────────────────────────── */}
      <div className={cn("flex flex-col gap-1 p-2 border-b border-border flex-shrink-0", isCollapsed && "items-center")}>
        <SidebarBtn
          icon={<Plus className="h-4 w-4" />}
          label="New Conversation"
          collapsed={isCollapsed}
          onClick={onNewChat}
          variant="primary"
        />
        <SidebarBtn
          icon={isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          label={isUploading ? "Processing…" : "Upload Document"}
          collapsed={isCollapsed}
          onClick={onUploadClick}
          disabled={isUploading}
        />
        <SidebarBtn
          icon={<Download className="h-4 w-4" />}
          label="Save Session"
          collapsed={isCollapsed}
          onClick={onExportSession}
        />
        <SidebarBtn
          icon={<Upload className="h-4 w-4" />}
          label="Load Session"
          collapsed={isCollapsed}
          onClick={onImportSession}
        />
        {isCollapsed && (
          <button
            onClick={onToggleCollapse}
            title="Expand sidebar"
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ── Scrollable content ─────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">

        {/* Category Switcher */}
        {!isCollapsed && (
          <div className="px-3 pt-4 pb-2">
            <div className="flex items-center gap-2 px-1 pb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]"></span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Active Mode:</span>
              <span className="text-xs font-bold text-foreground capitalize">{activeCategory === "document" ? "Docs" : activeCategory}</span>
            </div>
            <div className="flex bg-muted/50 p-1 rounded-lg">
              {(["document", "data", "code", "all"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => onCategoryChange(cat)}
                  className={cn(
                    "flex-1 text-[11px] font-medium py-1.5 rounded-md capitalize transition-all",
                    activeCategory === cat ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {cat === "document" ? "Docs" : cat}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Documents */}
        {documents.filter(d => activeCategory === "all" || d.category === activeCategory).length > 0 && (
          <section className="py-2">
            {!isCollapsed && (
              <div className="flex items-center gap-1.5 px-4 pb-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Documents
                </span>
                <span className="text-[10px] bg-muted text-muted-foreground rounded px-1 leading-4">
                  {documents.filter(d => activeCategory === "all" || d.category === activeCategory).length}
                </span>
              </div>
            )}
            <div className="px-2 space-y-px">
                {documents
                  .filter((d) => activeCategory === "all" || d.category === activeCategory)
                  .map((doc) => (
                  <div
                    key={doc.id}
                    className={cn(
                    "group flex items-center gap-2 rounded-md px-2 py-1.5 min-w-0",
                    "hover:bg-accent transition-colors",
                    isCollapsed && "justify-center",
                  )}
                >
                  <DocStatusIcon status={doc.status} filename={doc.filename} />
                  {!isCollapsed && (
                    <>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground truncate leading-snug">
                          {doc.filename.replace(/\.pdf$/i, "")}
                        </p>
                        <p className="text-[10px] text-muted-foreground leading-snug">
                          {doc.status === "embedding"
                            ? "indexing…"
                            : doc.status === "processing"
                            ? "extracting…"
                            : doc.chunk_count
                            ? `${doc.chunk_count} sections`
                            : doc.status === "error"
                            ? "error"
                            : ""}
                        </p>
                      </div>
                      {doc.status === "ready" && (
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => { e.stopPropagation(); setPeekDoc(doc); }}
                            className="p-1 text-muted-foreground hover:text-foreground transition-all flex-shrink-0"
                            title="View Document Details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); onToggleDocActive(doc.id); }}
                            className="p-1 text-muted-foreground hover:text-primary transition-all flex-shrink-0"
                            title={activeDocIds.has(doc.id) ? "Exclude document from search" : "Include document in search"}
                          >
                            {activeDocIds.has(doc.id) ? <CheckSquare className="h-3.5 w-3.5 text-primary" /> : <Square className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); onRemoveDoc(doc.id); }}
                            className="p-1 text-muted-foreground hover:text-destructive transition-all flex-shrink-0"
                            title="Delete document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Empty state (filtered by category) */}
        {documents.filter(d => activeCategory === "all" || d.category === activeCategory).length === 0 && !isCollapsed && (
          <div className="px-4 py-4 border-t border-border mt-2">
            <p className="text-[11px] text-muted-foreground leading-relaxed text-center">
              No {activeCategory === "document" ? "documents" : activeCategory === "all" ? "files" : activeCategory} uploaded yet.
            </p>
          </div>
        )}

        {/* History Search & Recents */}
        {!isCollapsed && chatHistory.length > 0 && (
          <section className="py-2 border-t border-border">
            <div className="px-4 pb-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  History
                </span>
              </div>
              <div className="relative group">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <input
                  type="text"
                  placeholder="Search history..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full bg-muted/40 border border-border rounded-lg pl-8 pr-3 py-1.5 text-[11px] placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 focus:bg-background/80 transition-all shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)]"
                />
              </div>
            </div>
            {recentQueries.length > 0 ? (
              <div className="px-2 space-y-px max-h-[30vh] overflow-y-auto custom-scrollbar">
                {recentQueries.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => onRecentClick(q.originalIdx)}
                    className="w-full flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-accent transition-colors text-left group"
                  >
                    <MessageSquare className="h-3 w-3 text-muted-foreground group-hover:text-primary flex-shrink-0 mt-0.5 transition-colors" />
                    <p className="text-xs text-muted-foreground group-hover:text-foreground truncate transition-colors font-sans">{q.content}</p>
                  </button>
                ))}
              </div>
            ) : (
              historySearch && (
                <div className="px-4 py-2 text-center">
                  <p className="text-[10px] text-muted-foreground italic">No matches found</p>
                </div>
              )
            )}
          </section>
        )}

        {/* Empty hint */}
        {documents.length === 0 && !isCollapsed && (
          <div className="px-4 py-4 border-t border-border">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Upload a document to get started. Your documents and recent questions will appear here.
            </p>
          </div>
        )}
      </div>

      {peekDoc && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/50 backdrop-blur-sm p-4 animate-in fade-in duration-200" onClick={(e) => { e.stopPropagation(); setPeekDoc(null); }}>
          <div className="bg-card/90 backdrop-blur-xl w-full max-w-sm rounded-[24px] border border-white/10 shadow-2xl p-6 flex flex-col gap-5 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3.5">
                <div className="p-3 bg-muted/80 rounded-2xl shadow-inner border border-white/5">{getFileIcon(peekDoc.filename, "h-6 w-6", true)}</div>
                <div className="flex flex-col justify-center">
                  <h3 className="text-[15px] font-bold truncate max-w-[190px] text-foreground leading-tight">{peekDoc.filename}</h3>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-1 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary/80"></span>
                    {peekDoc.category} Workspace
                  </p>
                </div>
              </div>
              <button onClick={() => setPeekDoc(null)} className="text-muted-foreground hover:text-foreground bg-muted/60 p-2 rounded-full transition-colors"><X className="h-4 w-4" /></button>
            </div>
            
            <div className="grid grid-cols-2 gap-3 mt-1">
              <div className="bg-background/60 backdrop-blur-md border border-border/80 rounded-2xl p-4 flex flex-col items-center justify-center shadow-sm">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5 font-bold">Status</span>
                <span className="text-sm font-bold capitalize text-foreground flex items-center gap-2">
                   {peekDoc.status === "ready" ? <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></div> : <Loader2 className="w-3 h-3 animate-spin"/>}
                   {peekDoc.status}
                </span>
              </div>
              <div className="bg-background/60 backdrop-blur-md border border-border/80 rounded-2xl p-4 flex flex-col items-center justify-center shadow-sm">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5 font-bold">Chunks</span>
                <span className="text-sm font-bold text-foreground bg-primary/10 text-primary px-3 py-1 rounded-full">{peekDoc.chunk_count || 0}</span>
              </div>
            </div>
            
            <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 mt-1">
               <p className="text-[12px] text-primary/90 leading-relaxed font-medium">
                 This file's semantic vectors are secured in your local browser memory space. DocRAG can instantly formulate contextual queries against its internal text chunks.
               </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

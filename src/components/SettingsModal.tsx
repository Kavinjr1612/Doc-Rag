import React, { useState } from "react";
import {
  X, Key, ExternalLink, CheckCircle, Eye, EyeOff,
  Trash2, Sparkles, Building2, Server, Terminal, Download,
  Globe, Zap, Settings, SlidersHorizontal, Gauge, MessageSquare,
  ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  setGroqApiKey, clearGroqApiKey, hasEnvGroqKey, hasUserGroqKey,
  setGeminiApiKey, clearGeminiApiKey, hasUserGeminiKey,
  getOllamaHost, setOllamaHost
} from "@/lib/ai";
import { DEFAULT_SETTINGS, type RagSettings, type AnswerLength } from "@/components/SettingsPanel";

// ─── Model Registries ─────────────────────────────────
export const CLOUD_MODELS = [
  { id: "gemini-2.5-flash",  label: "Gemini 2.5 Flash",  badge: "Fast",     provider: "Google" },
  { id: "gemini-2.5-pro",    label: "Gemini 2.5 Pro",    badge: "Best",     provider: "Google" },
  { id: "gemini-1.5-flash",  label: "Gemini 1.5 Flash",  badge: "Fast",     provider: "Google" },
  { id: "gemini-1.5-pro",    label: "Gemini 1.5 Pro",    badge: "Best",     provider: "Google" },
  { id: "llama3-70b-8192",   label: "Llama 3 70B",       badge: "Powerful", provider: "Groq"   },
  { id: "mixtral-8x7b-32768",label: "Mixtral 8x7B",      badge: "Balanced", provider: "Groq"   },
  { id: "gemma2-9b-it",      label: "Gemma 2 9B",        badge: "Light",    provider: "Groq"   },
];

export const OLLAMA_MODELS = [
  { id: "ollama-llama3.2:1b", label: "Llama 3.2 (1B)",  pull: "llama3.2:1b" },
  { id: "ollama-qwen2.5:1.5b",label: "Qwen 2.5 (1.5B)", pull: "qwen2.5:1.5b"},
  { id: "ollama-llama3.2",    label: "Llama 3.2 (3B)",  pull: "llama3.2"    },
  { id: "ollama-qwen2.5:3b",  label: "Qwen 2.5 (3B)",   pull: "qwen2.5:3b"  },
  { id: "ollama-gemma2:2b",   label: "Gemma 2 (2B)",    pull: "gemma2:2b"   },
  { id: "ollama-mistral",     label: "Mistral 7B",      pull: "mistral"     },
  { id: "ollama-llama3",      label: "Llama 3 (8B)",    pull: "llama3"      },
  { id: "ollama-qwen2.5",     label: "Qwen 2.5 (7B)",   pull: "qwen2.5"     },
  { id: "ollama-gemma2",      label: "Gemma 2 (9B)",    pull: "gemma2"      },
];

// OLLAMA_STEPS removed in favor of full-page OllamaSetupPage

// ─── Subcomponents ────────────────────────────────────
function KeyInput({ value, onChange, show, setShow, onSave, placeholder }: {
  value: string; onChange: (v: string) => void;
  show: boolean; setShow: (v: boolean) => void;
  onSave: () => void; placeholder: string;
}) {
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input type={show ? "text" : "password"} placeholder={placeholder} value={value}
          onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onSave()}
          className="text-sm pr-9 bg-background h-9" />
        <button type="button" onClick={() => setShow(!show)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      <Button size="sm" onClick={onSave} disabled={!value.trim()} className="h-9">Save</Button>
    </div>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number;
  step: number; format: (v: number) => string; onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="text-sm font-mono font-semibold text-foreground bg-muted rounded-lg px-2 py-0.5">{format(value)}</span>
      </div>
      <div className="relative h-5 flex items-center">
        <div className="w-full h-1.5 bg-muted rounded-full relative">
          <div className="absolute h-1.5 bg-primary rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer h-5" />
        <div className="absolute w-4 h-4 bg-white border-2 border-primary rounded-full shadow pointer-events-none"
          style={{ left: `calc(${pct}% - 8px)` }} />
      </div>
    </div>
  );
}

// ─── Props ────────────────────────────────────────────
export interface SettingsModalProps {
  settings: RagSettings;
  onChange: (s: RagSettings) => void;
  onKeySet: () => void;
  openPanel: "settings" | "api" | null;
  onClose: () => void;
  onOpenWizard?: () => void;
}

export function SettingsModal({ settings, onChange, onKeySet, openPanel, onClose, onOpenWizard }: SettingsModalProps) {
  const [groqInput,   setGroqInput]   = useState("");
  const [geminiInput, setGeminiInput] = useState("");
  const [showGroq,    setShowGroq]    = useState(false);
  const [showGemini,  setShowGemini]  = useState(false);
  const [ollamaHost,  setOllamaHostInput]  = useState(getOllamaHost());
  const [isEditingHost, setIsEditingHost] = useState(false);

  const builtInGroq    = hasEnvGroqKey();
  const usingOwnGroq   = hasUserGroqKey();
  const usingOwnGemini = hasUserGeminiKey();

  function saveGroq()   { if (!groqInput.trim())   return; setGroqApiKey(groqInput.trim());   setGroqInput("");   onKeySet(); }
  function saveGemini() { if (!geminiInput.trim())  return; setGeminiApiKey(geminiInput.trim()); setGeminiInput(""); onKeySet(); }

  const activeOllama = OLLAMA_MODELS.find(m => m.id === settings.model);

  const ANSWER_LENGTHS: { id: AnswerLength; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: "short",    label: "Short",    desc: "2–3 sentences",        icon: <MessageSquare className="h-4 w-4" /> },
    { id: "balanced", label: "Balanced", desc: "A few paragraphs",     icon: <SlidersHorizontal className="h-4 w-4" /> },
    { id: "detailed", label: "Detailed", desc: "Full structured answer",icon: <Gauge className="h-4 w-4" /> },
  ];

  if (!openPanel) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-6 bg-background/70 backdrop-blur-xl"
      onClick={onClose}>
      <div className="w-full max-w-4xl bg-card border border-border/60 rounded-[28px] shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 fade-in duration-200"
        onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-8 py-5 border-b border-border/60 flex-shrink-0">
          <div className="flex items-center gap-3">
            {openPanel === "api"
              ? <><div className="p-2 bg-primary/10 rounded-xl"><Key className="h-5 w-5 text-primary" /></div>
                  <div><h2 className="text-lg font-bold text-foreground">API Keys & Local Inference</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Keys are stored only in your browser</p></div></>
              : <><div className="p-2 bg-primary/10 rounded-xl"><Settings className="h-5 w-5 text-primary" /></div>
                  <div><h2 className="text-lg font-bold text-foreground">RAG Settings</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Fine-tune retrieval and generation parameters</p></div></>}
          </div>
          <button onClick={onClose} className="p-2.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent transition-all">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-8 space-y-6">

          {/* ════ API PANEL ════ */}
          {openPanel === "api" && (<>
            {/* Cloud provider keys */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4">Cloud API Keys</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                {/* Gemini */}
                <div className="border border-border/80 rounded-2xl bg-background/50 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
                    <div className="flex items-center gap-2.5">
                      <Building2 className="h-4 w-4 text-blue-500" />
                      <div>
                        <p className="text-sm font-bold text-foreground">Google Gemini</p>
                        <p className="text-[10px] text-muted-foreground">Recommended · Most capable</p>
                      </div>
                    </div>
                    {usingOwnGemini ? (
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 text-[10px] text-emerald-500 font-bold"><CheckCircle className="h-3 w-3" /> Active</span>
                        <Button variant="ghost" size="sm" onClick={() => { clearGeminiApiKey(); onKeySet(); }}
                          className="text-[10px] h-6 px-2 text-muted-foreground hover:text-destructive gap-1"><Trash2 className="h-3 w-3" /> Remove</Button>
                      </div>
                    ) : (
                      <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer"
                        className="text-[11px] text-primary hover:underline flex items-center gap-1">Get free key <ExternalLink className="h-3 w-3" /></a>
                    )}
                  </div>
                  <div className="p-5">
                    {usingOwnGemini
                      ? <p className="text-xs text-muted-foreground bg-muted px-3 py-2 rounded-xl">Gemini API key is saved and active.</p>
                      : <KeyInput value={geminiInput} onChange={setGeminiInput} show={showGemini} setShow={setShowGemini} onSave={saveGemini} placeholder="AIzaSy..." />}
                  </div>
                </div>

                {/* Groq */}
                <div className="border border-border/80 rounded-2xl bg-background/50 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="h-4 w-4 text-purple-500" />
                      <div>
                        <p className="text-sm font-bold text-foreground">Groq</p>
                        <p className="text-[10px] text-muted-foreground">Llama 3 · Mixtral · Ultra-fast</p>
                      </div>
                    </div>
                    {(usingOwnGroq || builtInGroq) ? (
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 text-[10px] text-emerald-500 font-bold"><CheckCircle className="h-3 w-3" />{builtInGroq && !usingOwnGroq ? "Built-in" : "Active"}</span>
                        {usingOwnGroq && <Button variant="ghost" size="sm" onClick={() => { clearGroqApiKey(); onKeySet(); }}
                          className="text-[10px] h-6 px-2 text-muted-foreground hover:text-destructive gap-1"><Trash2 className="h-3 w-3" /> Remove</Button>}
                      </div>
                    ) : (
                      <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer"
                        className="text-[11px] text-primary hover:underline flex items-center gap-1">Get free key <ExternalLink className="h-3 w-3" /></a>
                    )}
                  </div>
                  <div className="p-5 space-y-3">
                    {builtInGroq && !usingOwnGroq && <p className="text-xs text-muted-foreground bg-muted px-3 py-2 rounded-xl">Using built-in key. Add your own to increase rate limits.</p>}
                    {usingOwnGroq && <p className="text-xs text-muted-foreground bg-muted px-3 py-2 rounded-xl">Personal Groq key is active.</p>}
                    <KeyInput value={groqInput} onChange={setGroqInput} show={showGroq} setShow={setShowGroq} onSave={saveGroq}
                      placeholder={usingOwnGroq ? "Replace with a new gsk_ key..." : "gsk_..."} />
                  </div>
                </div>
              </div>
            </div>

            {/* Ollama local section */}
            <div className="border border-amber-500/30 rounded-2xl bg-amber-500/5 overflow-hidden">
              <div className="px-6 py-4 border-b border-amber-500/20 flex items-center gap-3">
                <Server className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-foreground">Free Local Inference — Ollama</h3>
                  <p className="text-xs text-amber-600/80">No API key required · 100% private · Runs on your computer</p>
                </div>
                {activeOllama && <span className="ml-auto text-[10px] font-bold text-amber-600 bg-amber-500/20 px-2 py-1 rounded-full">Active: {activeOllama.label}</span>}
              </div>
              <div className="p-6 space-y-5">
                {/* Launch Button */}
                <div onClick={onOpenWizard} className="bg-primary/5 border border-primary/20 rounded-2xl p-6 flex items-center justify-between group cursor-pointer hover:bg-primary/10 transition-all active:scale-[0.98]">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-primary/10 rounded-xl group-hover:bg-primary/20 transition-colors">
                      <Sparkles className="h-6 w-6 text-primary" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-foreground">Launch Full Setup Guide</p>
                      <p className="text-xs text-muted-foreground">Follow our detailed 10-step guide for a perfect connection.</p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors translate-x-0 group-hover:translate-x-1 duration-300" />
                </div>

                {/* Change Host Logic */}
                <div className="bg-background/40 border border-border/40 rounded-xl p-4 space-y-3">
                   <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-amber-500" />
                        <span className="text-xs font-bold text-foreground">Connection Link (Step 5)</span>
                      </div>
                      {!isEditingHost ? (
                        <Button variant="ghost" size="sm" onClick={() => setIsEditingHost(true)}
                          className="text-[10px] h-6 px-2 text-primary hover:bg-primary/5">Change Link</Button>
                      ) : (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" className="text-[10px] h-6 px-2" 
                            onClick={() => { setOllamaHostInput(getOllamaHost()); setIsEditingHost(false); }}>Cancel</Button>
                          <Button size="sm" className="text-[10px] h-6 px-3" 
                            onClick={() => { setOllamaHost(ollamaHost); setOllamaHostInput(getOllamaHost()); setIsEditingHost(false); onKeySet(); }}>Connect</Button>
                        </div>
                      )}
                   </div>
                   {!isEditingHost ? (
                     <p className="text-[11px] text-muted-foreground font-mono bg-muted/30 px-3 py-1.5 rounded-lg border border-border/40">
                       {getOllamaHost()}
                     </p>
                   ) : (
                     <Input 
                       value={ollamaHost} 
                       onChange={(e) => setOllamaHostInput(e.target.value)}
                       placeholder="https://xyz.ngrok-free.app"
                       className="h-9 text-[11px] font-mono bg-background"
                     />
                   )}
                   {window.location.protocol === "https:" && !getOllamaHost().startsWith("https:") && (
                     <p className="text-[10px] text-destructive font-medium leading-tight">
                       ⚠️ Secure Connection Required: This website is secure (HTTPS). You must use an HTTPS link (Step 4 & 5) to connect your local AI.
                     </p>
                   )}
                </div>

                {/* Model tiles */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {OLLAMA_MODELS.map(m => (
                    <button key={m.id} onClick={() => onChange({ ...settings, model: m.id })}
                      className={`flex flex-col gap-2 p-4 rounded-xl border text-left transition-all ${
                        m.id === settings.model ? "border-amber-500 bg-amber-500/10 shadow-sm" : "border-border/60 bg-background/50 hover:border-amber-400/40 hover:bg-amber-500/5"}`}>
                      <Server className={`h-5 w-5 ${m.id === settings.model ? "text-amber-500" : "text-muted-foreground"}`} />
                      <div>
                        <p className={`text-sm font-semibold ${m.id === settings.model ? "text-amber-600" : "text-foreground"}`}>{m.label}</p>
                        <p className="text-[10px] text-muted-foreground font-mono mt-0.5">ollama run {m.pull}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>)}

          {/* ════ SETTINGS PANEL ════ */}
          {openPanel === "settings" && (<>

            {/* Model Selection */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4">Active AI Model</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {CLOUD_MODELS.map(m => (
                  <button key={m.id} onClick={() => onChange({ ...settings, model: m.id })}
                    className={`flex flex-col gap-2 p-3.5 rounded-xl border text-left transition-all ${
                      m.id === settings.model ? "border-primary bg-primary/5 shadow-sm" : "border-border/60 bg-background/50 hover:border-primary/40 hover:bg-accent/30"}`}>
                    <div className={`w-2.5 h-2.5 rounded-full ${m.provider === "Google" ? "bg-blue-500" : "bg-purple-500"}`} />
                    <div>
                      <p className={`text-sm font-semibold leading-tight ${m.id === settings.model ? "text-primary" : "text-foreground"}`}>{m.label}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{m.provider} · {m.badge}</p>
                    </div>
                  </button>
                ))}
                {OLLAMA_MODELS.map(m => (
                  <button key={m.id} onClick={() => onChange({ ...settings, model: m.id })}
                    className={`flex flex-col gap-2 p-3.5 rounded-xl border text-left transition-all ${
                      m.id === settings.model ? "border-amber-500 bg-amber-500/10 shadow-sm" : "border-border/60 bg-background/50 hover:border-amber-400/40 hover:bg-amber-500/5"}`}>
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <div>
                      <p className={`text-sm font-semibold leading-tight ${m.id === settings.model ? "text-amber-600" : "text-foreground"}`}>{m.label}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Ollama · Local</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-border/60" />

            {/* Answer Length */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-4">Answer Length</p>
              <div className="grid grid-cols-3 gap-3">
                {([
                  { id: "short",    label: "Short",    desc: "2–3 sentences",         icon: <MessageSquare className="h-5 w-5" /> },
                  { id: "balanced", label: "Balanced", desc: "A few paragraphs",      icon: <SlidersHorizontal className="h-5 w-5" /> },
                  { id: "detailed", label: "Detailed", desc: "Full structured answer", icon: <Gauge className="h-5 w-5" /> },
                ] as { id: AnswerLength; label: string; desc: string; icon: React.ReactNode }[]).map(opt => (
                  <button key={opt.id} onClick={() => onChange({ ...settings, answerLength: opt.id })}
                    className={`flex flex-col items-center gap-2.5 p-5 rounded-xl border text-center transition-all ${
                      settings.answerLength === opt.id ? "border-primary bg-primary/5 shadow-sm" : "border-border/60 bg-background/50 hover:border-primary/40 hover:bg-accent/30"}`}>
                    <span className={settings.answerLength === opt.id ? "text-primary" : "text-muted-foreground"}>{opt.icon}</span>
                    <div>
                      <p className={`text-sm font-bold ${settings.answerLength === opt.id ? "text-primary" : "text-foreground"}`}>{opt.label}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-border/60" />

            {/* Advanced Sliders */}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-5">Retrieval Parameters</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <Slider label="Results (Top-K)" value={settings.topK} min={1} max={8} step={1}
                  format={(v) => `${v} passages`} onChange={(v) => onChange({ ...settings, topK: v })} />
                <Slider label="Similarity Threshold" value={settings.threshold} min={0.05} max={0.8} step={0.05}
                  format={(v) => v.toFixed(2)} onChange={(v) => onChange({ ...settings, threshold: v })} />
                <Slider label="Temperature (Creativity)" value={settings.temperature} min={0} max={1} step={0.05}
                  format={(v) => v.toFixed(2)} onChange={(v) => onChange({ ...settings, temperature: v })} />
              </div>
            </div>

            <div className="border-t border-border/60" />

            {/* Toggles */}
            <div className="flex items-center justify-between p-4 bg-background/50 border border-border/60 rounded-2xl">
              <div>
                <p className="text-sm font-semibold text-foreground">Auto-summarize on Upload</p>
                <p className="text-xs text-muted-foreground mt-0.5">Automatically generate a summary when a new document is added</p>
              </div>
              <button onClick={() => onChange({ ...settings, autoSummarize: !settings.autoSummarize })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${settings.autoSummarize ? "bg-primary" : "bg-muted"}`}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${settings.autoSummarize ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>

            {/* Reset */}
            <div className="flex justify-between items-center pt-2">
              <button onClick={() => onChange(DEFAULT_SETTINGS)}
                className="text-sm text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors">
                Reset all to defaults
              </button>
              <Button onClick={onClose} className="px-8">Done</Button>
            </div>
          </>)}

          {openPanel === "api" && (
            <div className="flex justify-end pt-2">
              <Button onClick={onClose} className="px-8">Done</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

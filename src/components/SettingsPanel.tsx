import { useState } from "react";
import { Settings, X, ChevronDown, Server } from "lucide-react";
import { Button } from "@/components/ui/button";

export type AnswerLength = "short" | "balanced" | "detailed";
export type RagModel = string;

export interface RagSettings {
  model: string;
  topK: number;
  threshold: number;
  temperature: number;
  answerLength: AnswerLength;
  autoSummarize: boolean;
}

export const DEFAULT_SETTINGS: RagSettings = {
  model: "gemini-2.5-flash",
  topK: 5,
  threshold: 0.05,
  temperature: 0.2,
  answerLength: "balanced",
  autoSummarize: false,
};

const MODELS: { id: RagModel; label: string; badge: string }[] = [
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", badge: "Google Fast" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", badge: "Google Best" },
  { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash", badge: "Google Fast" },
  { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro", badge: "Google Best" },
  { id: "gemma2-9b-it", label: "Gemma 2 9B", badge: "Google Fast" },
  { id: "llama3-70b-8192", label: "Llama 3 70B", badge: "Groq Powerful" },
  { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B", badge: "Groq Balanced" },
  { id: "ollama-llama3.2:1b", label: "Ollama Llama 3.2 (1B)", badge: "Local Ultra Fast" },
  { id: "ollama-qwen2.5:1.5b", label: "Ollama Qwen 2.5 (1.5B)", badge: "Local Ultra Fast" },
  { id: "ollama-llama3.2", label: "Ollama Llama 3.2 (3B)", badge: "Local Fast" },
  { id: "ollama-qwen2.5:3b", label: "Ollama Qwen 2.5 (3B)", badge: "Local Fast" },
  { id: "ollama-gemma2:2b", label: "Ollama Gemma 2 (2B)", badge: "Local Fast" },
  { id: "ollama-llama3", label: "Ollama Llama 3", badge: "Local" },
  { id: "ollama-mistral", label: "Ollama Mistral", badge: "Local" },
  { id: "ollama-qwen2.5", label: "Ollama Qwen 2.5", badge: "Local" },
  { id: "ollama-gemma2", label: "Ollama Gemma 2", badge: "Local" },
];

const ANSWER_LENGTHS: { id: AnswerLength; label: string; desc: string }[] = [
  { id: "short", label: "Short", desc: "2–3 sentences" },
  { id: "balanced", label: "Balanced", desc: "A few paragraphs" },
  { id: "detailed", label: "Detailed", desc: "Full structured answer" },
];

interface SettingsPanelProps {
  settings: RagSettings;
  onChange: (s: RagSettings) => void;
  apiKeyNode?: React.ReactNode;
}

function Slider({
  label, value, min, max, step, format, onChange,
}: {
  label: string; value: number; min: number; max: number;
  step: number; format: (v: number) => string; onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-xs font-mono font-medium text-foreground bg-muted rounded px-1.5 py-0.5">{format(value)}</span>
      </div>
      <div className="relative h-4 flex items-center">
        <div className="w-full h-1 bg-muted rounded-full relative">
          <div className="absolute h-1 bg-primary rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer h-4"
        />
        <div
          className="absolute w-3.5 h-3.5 bg-white border-2 border-primary rounded-full shadow pointer-events-none"
          style={{ left: `calc(${pct}% - 7px)` }}
        />
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <button
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${checked ? "bg-primary" : "bg-muted"}`}
      >
        <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

export function SettingsPanel({ settings, onChange, apiKeyNode }: SettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);

  const current = MODELS.find((m) => m.id === settings.model) ?? MODELS[0];

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        className={`h-8 gap-1.5 text-xs transition-colors ${open ? "text-foreground bg-accent" : "text-muted-foreground hover:text-foreground"}`}
      >
        <Settings className="h-3.5 w-3.5" />
        Settings
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-20 w-80 bg-card border border-border rounded-2xl shadow-xl p-4 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">Query Settings</p>
              <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Answer length */}
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Answer length</span>
              <div className="grid grid-cols-3 gap-1 bg-muted rounded-lg p-1">
                {ANSWER_LENGTHS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onChange({ ...settings, answerLength: opt.id })}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-all ${
                      settings.answerLength === opt.id
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div>{opt.label}</div>
                    <div className="text-[10px] font-normal opacity-70">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Auto-summarize toggle */}
            <Toggle
              label="Auto-summarize on upload"
              checked={settings.autoSummarize}
              onChange={(v) => onChange({ ...settings, autoSummarize: v })}
            />

            <div className="border-t border-border" />

            {/* Model picker */}
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Model</span>
              <div className="relative">
                <button
                  onClick={() => setModelOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 bg-background border border-border rounded-lg text-sm hover:border-primary/50 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-sm text-foreground">{current.label}</span>
                    <span className="text-[10px] bg-primary/10 text-primary rounded-full px-1.5 py-0.5">{current.badge}</span>
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${modelOpen ? "rotate-180" : ""}`} />
                </button>
                {modelOpen && (
                  <div className="absolute top-full mt-1 left-0 right-0 z-30 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                    {MODELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => { onChange({ ...settings, model: m.id }); setModelOpen(false); }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 text-sm hover:bg-accent transition-colors ${m.id === settings.model ? "bg-primary/5 text-primary" : "text-foreground"}`}
                      >
                        <span>{m.label}</span>
                        <span className="text-[10px] bg-muted rounded-full px-1.5 py-0.5 text-muted-foreground">{m.badge}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sliders */}
            <Slider
              label="Results returned (Top-K)"
              value={settings.topK} min={1} max={8} step={1}
              format={(v) => `${v} passages`}
              onChange={(v) => onChange({ ...settings, topK: v })}
            />
            <Slider
              label="Similarity Threshold"
              value={settings.threshold}
              min={0.05} max={0.8} step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChange({ ...settings, threshold: v })}
            />
            <Slider
              label="Temperature (creativity)"
              value={settings.temperature} min={0} max={1} step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => onChange({ ...settings, temperature: v })}
            />

            <button
              onClick={() => onChange(DEFAULT_SETTINGS)}
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 pt-1"
            >
              Reset to defaults
            </button>

           <div className="space-y-4 pt-2">

            {settings.model.startsWith("ollama-") && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex gap-3 text-amber-600/90 items-start">
                 <Server className="h-5 w-5 flex-shrink-0 mt-0.5" />
                 <div className="text-sm">
                   <p className="font-semibold mb-1">Local Inference Enabled</p>
                   <p className="opacity-90 leading-relaxed">DocRAG will communicate directly with your local Ollama daemon at <code className="bg-amber-500/10 px-1 rounded">http://localhost:11434</code>. Ensure your selected model is pulled on your machine via terminal.</p>
                 </div>
              </div>
            )}

            {!settings.model.startsWith("ollama-") && apiKeyNode && (
              <div className="bg-muted p-4 rounded-xl border border-border">
                {apiKeyNode}
              </div>
            )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

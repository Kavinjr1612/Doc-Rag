import { useState } from "react";
import {
  Key, ExternalLink, CheckCircle, Eye, EyeOff,
  Trash2, ChevronDown, ChevronUp, Sparkles, Building2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  setGroqApiKey, clearGroqApiKey, hasEnvGroqKey, hasUserGroqKey,
  setGeminiApiKey, clearGeminiApiKey, hasUserGeminiKey, hasEnvGeminiKey,
  getOllamaHost, setOllamaHost, clearOllamaHost
} from "@/lib/ai";

interface ApiKeySetupProps {
  onKeySet: () => void;
  isConnected: boolean; // At least one is connected
}

export function ApiKeySetup({ onKeySet, isConnected }: ApiKeySetupProps) {
  const builtInGroq = hasEnvGroqKey();
  const builtInGemini = hasEnvGeminiKey();
  const [expanded, setExpanded] = useState(!builtInGroq && !builtInGemini && !hasUserGeminiKey() && !hasUserGroqKey());
  
  const [groqInput, setGroqInput] = useState("");
  const [geminiInput, setGeminiInput] = useState("");
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  
  const [ollamaHostInput, setOllamaHostInput] = useState(getOllamaHost());
  const [isEditingOllama, setIsEditingOllama] = useState(false);

  const usingOwnGroq = hasUserGroqKey();
  const usingOwnGemini = hasUserGeminiKey();
  const hasAnyKey = builtInGroq || builtInGemini || usingOwnGroq || usingOwnGemini;

  function handleSaveGroq() {
    if (!groqInput.trim()) return;
    setGroqApiKey(groqInput.trim());
    setGroqInput("");
    onKeySet();
  }

  function handleSaveGemini() {
    if (!geminiInput.trim()) return;
    setGeminiApiKey(geminiInput.trim());
    setGeminiInput("");
    onKeySet();
  }

  function handleResetGroq() {
    clearGroqApiKey();
    onKeySet();
  }

  function handleResetGemini() {
    clearGeminiApiKey();
    onKeySet();
  }

  // ── No keys set at all -> strict prompt ─────────────────
  if (!hasAnyKey) {
    return (
      <div className="border border-border rounded-md p-4 bg-card space-y-4">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">API Key Required</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Please provide at least one API key to use DocRAG. 
          Keys are stored locally in your browser.
        </p>
        
        <div className="space-y-3">
          {/* Gemini */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-blue-500" /> Google Gemini (Recommended)
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer"
                  className="text-primary hover:underline ml-auto flex items-center gap-0.5 font-normal text-[10px]">
                Get free key <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </label>
            <KeyInput 
              value={geminiInput} onChange={setGeminiInput} 
              show={showGeminiKey} setShow={setShowGeminiKey} 
              onSave={handleSaveGemini} placeholder="AIzaSy..." 
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="h-px bg-border flex-1" />
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">OR</span>
            <div className="h-px bg-border flex-1" />
          </div>

          {/* Groq */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Groq (Llama 3 / Mixtral)
              <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer"
                  className="text-primary hover:underline ml-auto flex items-center gap-0.5 font-normal text-[10px]">
                Get free key <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </label>
            <KeyInput 
              value={groqInput} onChange={setGroqInput} 
              show={showGroqKey} setShow={setShowGroqKey} 
              onSave={handleSaveGroq} placeholder="gsk_..." 
            />
          </div>
        </div>
      </div>
    );
  }

  // ── At least one key exists -> collapsible panel ─────────────────
  let statusText = "Ready — Using built-in keys";
  if (usingOwnGemini && usingOwnGroq) statusText = "Using your own Gemini & Groq keys";
  else if (usingOwnGemini && usingOwnGroq) statusText = "Using your Gemini & Groq keys";
  else if (usingOwnGemini && usingOwnGroq) statusText = "Using your Gemini & Groq keys";
  else if (usingOwnGemini) statusText = "Using your own Gemini key";
  else if (usingOwnGroq) statusText = "Using your own Groq key";
  else if (builtInGemini && builtInGroq) statusText = "Ready — Using built-in Gemini & Groq";
  else if (builtInGemini) statusText = "Ready — Using built-in Gemini";
  else if (builtInGroq) statusText = "Ready — Using built-in Groq";

  return (
    <div className="border border-border rounded-md bg-card overflow-hidden">
      <button
        className="w-full flex items-center gap-2.5 px-4 py-3 hover:bg-secondary/40 transition-colors text-left"
        onClick={() => setExpanded(!expanded)}
      >
        <Key className="h-3.5 w-3.5 text-primary flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
            <CheckCircle className="h-3.5 w-3.5 text-primary" />
            {statusText}
          </span>
        </div>
        {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                  : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-border space-y-4">
          <p className="text-[10px] text-muted-foreground">
             Provide multiple keys to unlock more models in the Settings panel.
          </p>
          
          {/* Gemini row */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-blue-500" /> Google Gemini
              </label>
              {usingOwnGemini ? (
                <Button variant="ghost" size="sm" onClick={handleResetGemini}
                  className="text-[10px] h-5 py-0 px-2 text-muted-foreground hover:text-destructive gap-1">
                  <Trash2 className="h-3 w-3" /> Remove
                </Button>
              ) : (
                <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer"
                    className="text-primary hover:underline flex items-center gap-0.5 font-normal text-[10px]">
                  Get key <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
            {!usingOwnGemini && (
              <KeyInput 
                value={geminiInput} onChange={setGeminiInput} 
                show={showGeminiKey} setShow={setShowGeminiKey} 
                onSave={handleSaveGemini} placeholder="AIzaSy..." 
              />
            )}
            {usingOwnGemini && (
              <div className="text-xs text-muted-foreground bg-muted p-2 rounded border border-border flex justify-between">
                <span>Gemini key is active.</span>
                {builtInGemini && <span className="opacity-50">Overrides built-in key.</span>}
              </div>
            )}
            {!usingOwnGemini && builtInGemini && (
              <p className="text-[10px] text-muted-foreground mt-1">Built-in Gemini key is currently powering Gemini models.</p>
            )}
          </div>

          {/* Groq row */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Groq
              </label>
              {usingOwnGroq ? (
                <Button variant="ghost" size="sm" onClick={handleResetGroq}
                  className="text-[10px] h-5 py-0 px-2 text-muted-foreground hover:text-destructive gap-1">
                  <Trash2 className="h-3 w-3" /> Remove
                </Button>
              ) : (
                <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer"
                    className="text-primary hover:underline flex items-center gap-0.5 font-normal text-[10px]">
                  Get key <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
            {!usingOwnGroq && (
              <KeyInput 
                value={groqInput} onChange={setGroqInput} 
                show={showGroqKey} setShow={setShowGroqKey} 
                onSave={handleSaveGroq} placeholder="gsk_..." 
              />
            )}
            {usingOwnGroq && (
              <div className="text-xs text-muted-foreground bg-muted p-2 rounded border border-border flex justify-between">
                <span>Groq key is active.</span>
                {builtInGroq && <span className="opacity-50">Overrides built-in key.</span>}
              </div>
            )}
            {builtInGroq && <p className="text-[10px] text-muted-foreground mt-1">Built-in Groq key is currently powering Groq models.</p>}
          </div>

          <div className="h-px bg-border my-4" />

          {/* Ollama Host */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-orange-500" /> Ollama Host
              </label>
              {!isEditingOllama && (
                <Button variant="ghost" size="sm" onClick={() => setIsEditingOllama(true)}
                  className="text-[10px] h-5 py-0 px-2 text-primary hover:bg-primary/5">
                  Change
                </Button>
              )}
            </div>
            
            {!isEditingOllama ? (
              <div className="text-[11px] text-muted-foreground bg-muted/30 p-2 rounded border border-border/50 font-mono">
                {getOllamaHost()}
              </div>
            ) : (
              <div className="space-y-2">
                <Input
                  value={ollamaHostInput}
                  onChange={(e) => setOllamaHostInput(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="h-8 text-[11px] font-mono"
                />
                <div className="flex gap-2">
                  <Button size="sm" className="h-7 text-[10px] flex-1" onClick={() => {
                    setOllamaHost(ollamaHostInput.trim() || "http://localhost:11434");
                    setIsEditingOllama(false);
                    onKeySet();
                  }}>
                    Save Host
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-[10px] flex-1" onClick={() => {
                    setOllamaHostInput(getOllamaHost());
                    setIsEditingOllama(false);
                  }}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            
            {window.location.protocol === "https:" && !getOllamaHost().startsWith("https:") && (
              <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg text-[10px] text-amber-600 space-y-2">
                <div className="font-bold flex items-center gap-1.5 uppercase tracking-wider">
                  <Sparkles className="h-3 w-3" /> Production / Netlify Note
                </div>
                <p className="leading-relaxed">
                  You are on an HTTPS site. Standard Ollama (http://localhost:11434) is blocked by browsers for security. 
                </p>
                <div className="bg-background/50 p-2 rounded border border-amber-500/10 space-y-1.5">
                  <p className="font-semibold text-foreground">How to use Ollama here (3 steps):</p>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>Run <code className="bg-muted px-1 rounded">ngrok http 11434 --host-header="localhost:11434"</code> on your machine</li>
                    <li>Copy the <code className="text-primary font-bold">https://</code> address it gives you (and open it once in a tab to click "Visit Site" if prompted)</li>
                    <li>Paste it into the <strong>"Ollama Host"</strong> field above and Save</li>
                  </ol>
                </div>
                <p className="opacity-70 italic font-medium">Alternative: Switch to Gemini or Groq keys for zero-config production use.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function KeyInput({
  value, onChange, show, setShow, onSave, placeholder
}: {
  value: string; onChange: (v: string) => void; 
  show: boolean; setShow: (v: boolean) => void; 
  onSave: () => void; placeholder: string;
}) {
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input
          type={show ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSave()}
          className="text-sm pr-9 bg-background h-8"
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      <Button size="sm" onClick={onSave} disabled={!value.trim()} className="h-8">
        Save
      </Button>
    </div>
  );
}

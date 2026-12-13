import React, { useState, useEffect } from "react";
import { 
  X, Download, Terminal, Globe, Zap, Sparkles, Key, CheckCircle, 
  ArrowLeft, ArrowRight, Server, Shield, Activity, ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getOllamaHost, setOllamaHost, normalizeOllamaHost } from "@/lib/ai";
import { toast } from "sonner";

interface OllamaSetupPageProps {
  onClose: () => void;
  onConnected?: (detectedModelId?: string) => void;
}

const STEPS = [
  {
    icon: <Download className="h-6 w-6 text-amber-500" />,
    title: "1. Install AI Engine",
    desc: "Download and install 'Ollama'. This is the software that runs the AI brains on your computer.",
    action: { label: "1. Download Ollama", href: "https://ollama.com/download" }
  },
  {
    icon: <Terminal className="h-6 w-6 text-amber-500" />,
    title: "2. Open PowerShell [Admin]",
    desc: "Search Windows for 'PowerShell', right-click it, and choose 'Run as Administrator'.",
    tip: "It must say 'Administrator' in the top bar of the window."
  },
  {
    icon: <Globe className="h-6 w-6 text-amber-500" />,
    title: "3. Set Permission [PowerShell]",
    desc: "Paste this into PowerShell and hit Enter. This lets the web page talk to your AI locally.",
    code: `[System.Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', '*', 'User')`,
    tip: "If it asks to overwrite, type 'Y' and hit Enter."
  },
  {
    icon: <Activity className="h-6 w-6 text-amber-500" />,
    title: "4. RESTART OLLAMA",
    desc: "Close Ollama from your taskbar (near the clock) and open it again now.",
    tip: "The AI needs to reload to see the new permission."
  },
  {
    icon: <Shield className="h-6 w-6 text-amber-500" />,
    title: "5. Get Ngrok & Unzip",
    desc: "Sign up at Ngrok. Download the .zip file, right-click it, and choose 'Extract All'.",
    action: { label: "2. Get Ngrok Zip", href: "https://ngrok.com/download" },
    tip: "You MUST unzip it before it will work!"
  },
  {
    icon: <Key className="h-6 w-6 text-amber-500" />,
    title: "6. Add Authtoken [PowerShell]",
    desc: "Log in to your Ngrok account, find 'Your Authtoken' in the menu, and paste this into PowerShell:",
    code: `ngrok config add-authtoken YOUR_TOKEN_HERE`,
    tip: "If it says 'not recognized', drag the ngrok.exe file into the window first!",
    action: { label: "Go to Authtoken Page", href: "https://dashboard.ngrok.com/get-started/your-authtoken" }
  },
  {
    icon: <Globe className="h-6 w-6 text-amber-500" />,
    title: "7. Start Bridge [PowerShell]",
    desc: "Paste this into PowerShell to create a secure bridge between this site and your AI:",
    code: `ngrok http 11434 --host-header="localhost:11434"`,
    tip: "The --host-header flag prevents Ollama 403 Forbidden errors. Keep this window open!"
  },
  {
    icon: <Download className="h-6 w-6 text-amber-500" />,
    title: "8. Download AI Brain [PowerShell]",
    desc: "Pick ONE model from the performance & size tier list below (click a card to copy its command):",
    models: [
      {
        name: "Qwen 2.5 (1.5B)",
        tier: "S-Tier · Best Overall",
        size: "~1.1 GB",
        perf: "Fastest value · Best accuracy-per-GB & JSON",
        code: "ollama pull qwen2.5:1.5b",
        recommended: true
      },
      {
        name: "Llama 3.2 (1B)",
        tier: "S-Tier Speed · Fastest",
        size: "~1.3 GB",
        perf: "Quickest CPU replies · 128K context",
        code: "ollama pull llama3.2:1b"
      },
      {
        name: "Llama 3.2 (3B)",
        tier: "A-Tier · Balanced",
        size: "~2.0 GB",
        perf: "Stronger reasoning · Good on 8GB+ RAM",
        code: "ollama pull llama3.2"
      },
      {
        name: "Mistral 7B",
        tier: "B-Tier Speed · Detailed",
        size: "~4.1 GB",
        perf: "Most detailed · Dedicated GPU recommended",
        code: "ollama pull mistral"
      }
    ],
    tip: "Tier list: S = Instant/Fast on CPU (~1.1–1.3 GB) · A = Balanced (~2 GB) · B = Heavy/Detailed (~4.1 GB). You only need one!"
  },
  {
    icon: <Zap className="h-6 w-6 text-amber-500" />,
    title: "9. Link and Connect",
    desc: "Copy the 'https://' link from Ngrok and paste it into the box below.",
    isLinkInput: true
  },
  {
    icon: <CheckCircle className="h-6 w-6 text-amber-500" />,
    title: "10. Start Researching",
    desc: "Success! You are now using a 100% private AI research lab.",
    isSuccess: true
  }
];

export function OllamaSetupPage({ onClose, onConnected }: OllamaSetupPageProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [hostInput, setHostInput] = useState(getOllamaHost());
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    // Scroll to top on step change if needed
    window.scrollTo(0, 0);
  }, [currentStep]);

  const progress = ((currentStep + 1) / STEPS.length) * 100;
  const step = STEPS[currentStep];

  const handleTestConnection = async () => {
    const cleanHost = normalizeOllamaHost(hostInput);
    if (!cleanHost) return;
    setIsTesting(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      let res: Response;
      try {
        res = await fetch(`${cleanHost}/api/tags`, {
          headers: cleanHost.includes("ngrok") ? { "ngrok-skip-browser-warning": "true" } : undefined,
          signal: controller.signal,
        });
      } catch {
        // Fallback without custom header in case Ollama's CORS preflight rejects ngrok-skip-browser-warning
        res = await fetch(`${cleanHost}/api/tags`, { signal: controller.signal });
      }
      clearTimeout(timeoutId);

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/html")) {
        toast.error("Ngrok returned its HTML warning page. Open your ngrok URL in a new tab and click 'Visit Site', then try again.");
        return;
      }

      if (!res.ok) {
        if (res.status === 403) {
          toast.error('Ollama returned 403 Forbidden. Restart ngrok with: ngrok http 11434 --host-header="localhost:11434"');
        } else {
          toast.error(`Connected to link, but Ollama returned HTTP ${res.status}.`);
        }
        return;
      }

      const data = await res.json().catch(() => null);
      if (!data || !Array.isArray(data.models)) {
        toast.error("Link did not return valid Ollama model data.");
        return;
      }

      setOllamaHost(cleanHost);
      setHostInput(cleanHost);

      const knownIds = ["qwen2.5:1.5b", "llama3.2:1b", "llama3.2", "mistral"];
      const installedNames: string[] = data.models.map((m: any) => String(m.name || ""));
      const matchedBase = knownIds.find((id) => installedNames.some((n) => n === id || n.startsWith(`${id}:`)));
      const detectedModelId = matchedBase ? `ollama-${matchedBase}` : undefined;

      onConnected?.(detectedModelId);
      toast.success(
        installedNames.length > 0
          ? `Connected! Found ${installedNames.length} model(s): ${installedNames.slice(0, 3).join(", ")}`
          : "Connected to Ollama! Pull a model (e.g. ollama pull mistral) to start."
      );
      setCurrentStep(STEPS.length - 1);
    } catch {
      toast.error('Could not connect. Check that Ollama is running with OLLAMA_ORIGINS="*" and ngrok is started with --host-header="localhost:11434".');
    } finally {
      setIsTesting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Command copied!");
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-background flex flex-col items-center justify-start overflow-y-auto">
      {/* Background Decor */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-amber-500/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Navigation Header */}
      <div className="w-full max-w-6xl flex items-center justify-between p-6 relative z-50">
        <button onClick={onClose} className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors group">
          <div className="p-2 rounded-full border border-border group-hover:bg-accent transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </div>
          <span className="text-sm font-medium">Back to Research</span>
        </button>
        <div className="flex flex-col items-end">
          <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground">Setup Progress</p>
          <p className="text-lg font-bold tabular-nums">{currentStep + 1} <span className="text-muted-foreground">/ {STEPS.length}</span></p>
        </div>
      </div>

      {/* Main Content Card */}
      <main className="w-full max-w-3xl flex-1 flex flex-col items-center justify-center p-6 relative z-10">
        
        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-muted rounded-full mb-12 overflow-hidden shadow-inner">
          <div 
            className="h-full bg-primary transition-all duration-500 ease-out shadow-[0_0_15px_rgba(59,130,246,0.5)]"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="w-full bg-card/40 backdrop-blur-2xl border border-white/10 rounded-[40px] p-8 md:p-12 shadow-2xl animate-in zoom-in-95 fade-in duration-500 relative overflow-hidden ring-1 ring-white/10">
          
          <div className="flex flex-col items-center text-center space-y-6">
            <div className="p-5 bg-gradient-to-br from-amber-500/20 to-amber-500/5 rounded-3xl border border-amber-500/20 shadow-inner">
              {step.icon}
            </div>
            
            <div className="space-y-3">
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">{step.title}</h1>
              <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto">
                {step.desc}
              </p>
            </div>

            {step.code && (
              <div 
                onClick={() => copyToClipboard(step.code!)}
                className="w-full max-w-lg bg-black/60 border border-white/10 rounded-2xl p-4 font-mono text-sm text-amber-500 flex items-center justify-between cursor-pointer group hover:border-amber-500/40 transition-all hover:bg-black/70"
              >
                <div className="flex-1 overflow-x-auto whitespace-nowrap scrollbar-hide mr-4">
                  {step.code}
                </div>
                <Terminal className="h-4 w-4 opacity-50 group-hover:opacity-100 transition-opacity" />
              </div>
            )}

            {(step as any).models && (
              <div className="w-full flex flex-col gap-3 text-left">
                <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  <span>Performance & Size Tier List</span>
                  <span>Click to copy install command</span>
                </div>
                {(step as any).models.map((m: any, i: number) => (
                  <div 
                    key={i}
                    onClick={() => copyToClipboard(m.code)}
                    className={`w-full rounded-2xl p-4 group cursor-pointer transition-all border ${
                      m.recommended
                        ? "bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/15"
                        : "bg-black/40 border-white/10 hover:border-amber-500/30 hover:bg-black/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{m.name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          m.tier.startsWith("S-Tier")
                            ? "bg-emerald-500/20 text-emerald-400"
                            : m.tier.startsWith("A-Tier")
                              ? "bg-blue-500/20 text-blue-400"
                              : "bg-amber-500/20 text-amber-400"
                        }`}>
                          {m.tier}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold text-foreground/80 bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
                          {m.size}
                        </span>
                        <Download className="h-3.5 w-3.5 text-muted-foreground group-hover:text-amber-500 transition-colors" />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">{m.perf}</p>
                    <code className="text-xs font-mono text-amber-500/90 group-hover:text-amber-400 transition-colors">{m.code}</code>
                  </div>
                ))}
              </div>
            )}

            {step.tip && (
              <div className="bg-primary/5 text-primary border border-primary/10 rounded-xl px-4 py-2 text-xs font-medium italic">
                💡 Tip: {step.tip}
              </div>
            )}

            {step.action && (
              <a href={step.action.href} target="_blank" rel="noopener noreferrer" className="w-full max-w-xs">
                <Button variant="outline" className="w-full py-6 rounded-2xl border-2 hover:bg-accent gap-2 transition-all">
                  {step.action.label} <ExternalLink className="h-4 w-4" />
                </Button>
              </a>
            )}

            {/* Step 9 Content (Link Input) */}
            {(step as any).isLinkInput && (
              <div className="w-full max-w-lg space-y-4">
                <div className="relative">
                  <Input 
                    value={hostInput}
                    onChange={(e) => setHostInput(e.target.value)}
                    placeholder="https://xyz.ngrok-free.app"
                    className="h-14 px-6 rounded-2xl text-base font-mono bg-background/50 border-2"
                  />
                  <Globe className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground opacity-50" />
                </div>
                <Button 
                  onClick={handleTestConnection} 
                  disabled={isTesting || !hostInput.trim()}
                  className="w-full py-7 text-lg font-bold rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform"
                >
                  {isTesting ? "Testing Bridge..." : "Connect My AI"}
                </Button>
              </div>
            )}

            {/* Step 10 Content (Success) */}
            {(step as any).isSuccess && (
              <div className="w-full max-w-sm pt-4 animate-bounce">
                <Button 
                  onClick={onClose}
                  className="w-full py-8 text-xl font-bold rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-xl shadow-emerald-500/20"
                >
                  Go to Research Dashboard
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="w-full max-w-lg mt-12 flex items-center justify-between">
          <Button 
            variant="ghost" 
            onClick={() => setCurrentStep(prev => Math.max(0, prev - 1))}
            disabled={currentStep === 0}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Previous
          </Button>
          
          <div className="flex gap-1.5 focus-within:hidden">
            {STEPS.map((_, i) => (
              <div key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === currentStep ? "w-8 bg-primary" : "w-1.5 bg-muted"}`} />
            ))}
          </div>

          <Button 
            onClick={() => setCurrentStep(prev => Math.min(STEPS.length - 1, prev + 1))}
            disabled={currentStep === STEPS.length - 1 || (step as any).isLinkInput}
            className="flex items-center gap-2 px-8 py-6 rounded-2xl font-bold focus:ring-0"
          >
            {currentStep === 0 ? "Start Wizard" : "Continue"} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </main>

      <footer className="w-full p-8 text-center relative z-10">
        <p className="text-[10px] text-muted-foreground uppercase tracking-widest flex items-center justify-center gap-2">
          <Shield className="h-3 w-3" /> End-to-End Private Local Research Environment
        </p>
      </footer>
    </div>
  );
}

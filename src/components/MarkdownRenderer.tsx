import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { RechartsRenderer } from "./RechartsRenderer";

interface MarkdownRendererProps {
  content: string;
  className?: string;
  isStreaming?: boolean;
  onCitationClick?: (index: number) => void;
}

export const MarkdownRenderer = memo(function MarkdownRenderer({ 
  content, 
  className = "", 
  isStreaming = false,
  onCitationClick
}: MarkdownRendererProps) {
  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-bold text-foreground mt-4 mb-2 first:mt-0">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold text-foreground mt-4 mb-2 first:mt-0 pb-1 border-b border-border">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold text-foreground mt-3 mb-1.5 first:mt-0">{children}</h3>
          ),
          p: ({ children }) => (
            <p className="text-sm leading-relaxed text-foreground mb-3 last:mb-0">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-none space-y-1.5 mb-3 last:mb-0 pl-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 mb-3 last:mb-0">{children}</ol>
          ),
          li: ({ children, ...props }) => {
            // For unordered list items, add a custom bullet
            const isOrdered = !!(props as any).ordered;
            return (
              <li className="text-sm leading-relaxed text-foreground flex gap-2">
                {!isOrdered && (
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary/60 flex-shrink-0" />
                )}
                <span>{children}</span>
              </li>
            );
          },
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-muted-foreground">{children}</em>
          ),
          code: ({ children, className: codeClass }) => {
            const isBlock = codeClass?.includes("language-");
            const isRecharts = codeClass === "language-recharts" || codeClass === "language-json";
            
            if (isRecharts) {
              // While streaming, we show the raw code to avoid glitchy chart "reshaping"
              if (isStreaming) {
                return (
                  <div className="relative mb-4 bg-primary/5 border border-primary/20 rounded-xl p-8 flex flex-col items-center justify-center min-h-[200px] animate-pulse">
                    <div className="flex items-center gap-3 text-primary/60">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                      </span>
                      <span className="text-sm font-medium tracking-tight">Generating Visualization...</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground/60 mt-2">The AI is preparing your custom chart</p>
                  </div>
                );
              }

              let config = null;
              const codeContent = String(children);
              // Extract the first JSON-like object found in the block
              const match = codeContent.match(/\{[\s\S]*\}/);
              if (match) {
                let jsonStr = match[0].replace(/,\s*([\}\]])/g, '$1'); // clean internal trailing commas
                
                const trySuffixes = ['', '}', ']}', '}]}', '"}', '"]}', '"} ]}', '""}]}'];
                for (const suffix of trySuffixes) {
                  try {
                    config = JSON.parse(jsonStr.replace(/,\s*$/, '') + suffix);
                    if (config.type && config.data) break; // Valid chart found
                  } catch (e) {}
                }
              }

              const actualConfig = config ? (config.config && config.data ? config : (config.config || config)) : null;
              if (actualConfig && actualConfig.type && actualConfig.data) {
                return (
                  <div className="relative recharts-container-inline my-4">
                    <RechartsRenderer config={config} />
                  </div>
                );
              }

              // If it absolutely fails to parse any partial state, show the typing block
              return (
                <div className="relative mb-3">
                  <span className="absolute right-3 top-3 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                  </span>
                  <code className="block bg-muted/30 border border-border rounded-lg p-3 text-xs font-mono text-muted-foreground overflow-x-auto whitespace-pre">
                    {children}
                  </code>
                </div>
              );
            }

            return isBlock ? (
              <code className="block bg-muted/60 border border-border rounded-lg p-3 text-xs font-mono text-foreground overflow-x-auto mb-3">
                {children}
              </code>
            ) : (
              <code className="bg-muted/60 border border-border rounded px-1.5 py-0.5 text-xs font-mono text-foreground">
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="mb-3 last:mb-0">{children}</pre>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-primary/40 pl-4 italic text-muted-foreground text-sm mb-3">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="border-border my-3" />,
          a: ({ children, href }) => {
            const isCitation = href?.startsWith("citation:");
            if (isCitation && onCitationClick) {
              const index = parseInt(href.split(":")[1], 10);
              return (
                <button
                  onClick={() => onCitationClick(index)}
                  className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 rounded hover:bg-primary/20 transition-colors align-top mt-0.5 shadow-sm"
                  title={`View Source ${index}`}
                >
                  {children}
                </button>
              );
            }
            return (
              <a href={href} className="text-primary underline underline-offset-2 hover:text-primary/80" target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto mb-3">
              <table className="w-full text-sm border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
          th: ({ children }) => (
            <th className="text-left px-3 py-2 text-xs font-semibold text-muted-foreground border border-border">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-xs text-foreground border border-border">{children}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

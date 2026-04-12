import { memo } from "react";
import { MessageSquare, User } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatHistoryProps {
  messages: ChatMessage[];
  onCitationClick?: (index: number) => void;
}

export const ChatHistory = memo(function ChatHistory({ messages, onCitationClick }: ChatHistoryProps) {
  if (messages.length === 0) return null;

  return (
    <section className="animate-in fade-in duration-700">
      <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60 mb-8 flex items-center gap-2 px-1">
        <div className="h-px w-8 bg-border/40" />
        Research Thread
        <div className="h-px flex-1 bg-border/40" />
      </h2>
      <div className="space-y-10">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`${
                msg.role === "user"
                  ? "max-w-[85%] bg-muted/60 dark:bg-muted/30 text-foreground px-6 py-4 rounded-2xl border border-border/40"
                  : "w-full"
              }`}
            >
              {msg.role === "assistant" ? (
                <div className="font-serif-gen prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-headings:mb-4">
                  <MarkdownRenderer content={msg.content} onCitationClick={onCitationClick} />
                </div>
              ) : (
                <div className="text-[15px] font-medium leading-relaxed tracking-tight">
                  {msg.content}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});

import { Lightbulb } from "lucide-react";

interface FollowUpQuestionsProps {
  questions: string[];
  onSelect: (question: string) => void;
}

export function FollowUpQuestions({ questions, onSelect }: FollowUpQuestionsProps) {
  if (questions.length === 0) return null;

  return (
    <section>
      <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground mb-3 flex items-center gap-2">
        <Lightbulb className="h-3.5 w-3.5" />
        Related Questions
      </h2>
      <div className="space-y-1.5">
        {questions.map((q, idx) => (
          <button
            key={idx}
            onClick={() => onSelect(q)}
            className="w-full text-left text-sm px-3 py-2.5 bg-card border border-border rounded hover:border-primary/50 hover:bg-primary/5 transition-colors text-foreground"
          >
            {q}
          </button>
        ))}
      </div>
    </section>
  );
}

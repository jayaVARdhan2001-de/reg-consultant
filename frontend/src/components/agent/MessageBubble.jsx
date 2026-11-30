import { Copy, Download, BookOpen, Loader2, BrainCircuit } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { DelegationPanel } from "@/components/agent/DelegationPanel";
import { FeedbackBar } from "@/components/agent/FeedbackBar";

const download = (text) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url; a.download = `regulai-deliverable-${Date.now()}.md`; a.click();
  URL.revokeObjectURL(url);
};

const Sources = ({ sources }) => !sources?.length ? null : (
  <div className="mt-3 flex flex-wrap gap-1.5" data-testid="message-sources">
    <span className="eyebrow flex items-center gap-1 mr-1"><BookOpen className="w-3 h-3" />Sources</span>
    {sources.map((s) => (
      <span key={s.ref} title={s.text || ""} className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-[#1E2D4A] text-slate-400">
        [{s.ref}] {s.filename} · {Math.round(s.score * 100)}%
      </span>
    ))}
  </div>
);

export const MessageBubble = ({ m, onUpdate }) => {
  if (m.role === "user") {
    return (
      <div className="flex justify-end" data-testid="chat-user-message">
        <div className="max-w-[85%] bg-sky-500/10 border border-sky-500/30 rounded px-4 py-3 text-sm text-slate-100 whitespace-pre-wrap">{m.content}</div>
      </div>
    );
  }
  return (
    <div className="panel p-5 fade-up" data-testid="chat-assistant-message">
      <DelegationPanel plan={m.plan} delegations={m.delegations || []} />
      {m.status && m.streaming && !m.content && (
        <div className="flex items-center gap-2 text-sm text-slate-400" data-testid="agent-status"><Loader2 className="w-4 h-4 animate-spin text-sky-400" />{m.status}</div>
      )}
      {m.error && <div className="text-sm text-rose-400" data-testid="agent-error">{m.error}</div>}
      <div className={m.streaming ? "caret" : ""}><Markdown>{m.content}</Markdown></div>
      <Sources sources={m.sources} />
      {!m.streaming && m.id && (
        <>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
            {m.learnings_applied > 0 && <span className="inline-flex items-center gap-1 text-sky-400" data-testid="learnings-applied"><BrainCircuit className="w-3 h-3" />{m.learnings_applied} learned item(s) applied</span>}
            <button data-testid="copy-output-btn" className="inline-flex items-center gap-1 hover:text-slate-200" onClick={() => { navigator.clipboard.writeText(m.content); toast.success("Copied"); }}><Copy className="w-3 h-3" />Copy</button>
            <button data-testid="download-output-btn" className="inline-flex items-center gap-1 hover:text-slate-200" onClick={() => download(m.content)}><Download className="w-3 h-3" />Download .md</button>
          </div>
          <FeedbackBar message={m} onUpdate={onUpdate} />
        </>
      )}
    </div>
  );
};

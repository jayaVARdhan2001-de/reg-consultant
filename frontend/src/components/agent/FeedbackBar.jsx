import { useState } from "react";
import { Star, Check, X, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export const FeedbackBar = ({ message, onUpdate }) => {
  const { call } = useApi();
  const fb = message.feedback || {};
  const [rating, setRating] = useState(fb.rating || 0);
  const [mode, setMode] = useState(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (payload) => {
    setBusy(true);
    try {
      const r = await call("post", `/messages/${message.id}/feedback`, payload);
      onUpdate({ ...message, feedback: r.feedback });
      toast.success(r.learned ? `Agent learned ${r.learned} new item(s)` : "Feedback saved");
      setMode(null); setComment("");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="mt-4 pt-3 border-t border-[#1E2D4A]" data-testid={`feedback-bar-${message.id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="eyebrow flex items-center gap-1"><Sparkles className="w-3 h-3 text-sky-400" />Teach this agent</span>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} data-testid={`rate-star-${n}`} disabled={busy} onClick={() => { setRating(n); send({ rating: n, status: fb.status }); }}
              className="p-0.5 transition-transform hover:scale-110">
              <Star className={`w-4 h-4 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-600"}`} />
            </button>
          ))}
        </div>
        <button data-testid="approve-output-btn" disabled={busy} onClick={() => setMode("approved")}
          className={`text-xs px-2.5 py-1 rounded border inline-flex items-center gap-1 transition-colors ${fb.status === "approved" ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300" : "border-[#1E2D4A] text-slate-400 hover:text-emerald-300 hover:border-emerald-500/40"}`}>
          <Check className="w-3 h-3" />{fb.status === "approved" ? "Approved" : "Approve"}
        </button>
        <button data-testid="reject-output-btn" disabled={busy} onClick={() => setMode("rejected")}
          className={`text-xs px-2.5 py-1 rounded border inline-flex items-center gap-1 transition-colors ${fb.status === "rejected" ? "bg-rose-500/15 border-rose-500/50 text-rose-300" : "border-[#1E2D4A] text-slate-400 hover:text-rose-300 hover:border-rose-500/40"}`}>
          <X className="w-3 h-3" />{fb.status === "rejected" ? "Rejected" : "Reject / correct"}
        </button>
      </div>
      {mode && (
        <div className="mt-3 space-y-2 fade-up">
          <Textarea data-testid="feedback-comment-input" value={comment} onChange={(e) => setComment(e.target.value)} rows={2}
            placeholder={mode === "approved" ? "Optional: what made this good? (becomes a rule)" : "What should the agent do differently next time? (becomes a rule)"}
            className="bg-[#0B111C] border-[#1E2D4A] text-sm" />
          <div className="flex gap-2">
            <Button size="sm" data-testid="feedback-submit-btn" disabled={busy || (mode === "rejected" && !comment.trim())}
              onClick={() => send({ rating: rating || null, status: mode, comment })}
              className="bg-sky-500 hover:bg-sky-400 text-slate-950">{mode === "approved" ? "Approve & learn" : "Reject & learn"}</Button>
            <Button size="sm" variant="ghost" data-testid="feedback-cancel-btn" onClick={() => setMode(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
};

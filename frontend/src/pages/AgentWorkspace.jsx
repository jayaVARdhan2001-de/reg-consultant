import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { Plus, Send, Trash2, Loader2, Database } from "lucide-react";
import { toast } from "sonner";
import { useApi, streamChat, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { AgentIcon, AGENT_COLORS } from "@/components/AgentIcon";
import { MessageBubble } from "@/components/agent/MessageBubble";
import { SUGGESTIONS } from "@/components/agent/suggestions";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

const ConversationList = ({ convs, active, onSelect, onNew, onDelete }) => (
  <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-[#1E2D4A] bg-[#0B111C]">
    <div className="p-3">
      <button data-testid="new-conversation-btn" onClick={onNew} className="w-full flex items-center justify-center gap-2 text-sm py-2 rounded border border-[#1E2D4A] text-slate-300 hover:border-sky-500/50 hover:text-sky-300 transition-colors"><Plus className="w-4 h-4" />New session</button>
    </div>
    <div className="flex-1 overflow-y-auto scroll-thin px-2 pb-3 space-y-0.5" data-testid="conversation-list">
      {convs.length === 0 && <p className="text-xs text-slate-600 px-2">No sessions yet.</p>}
      {convs.map((c) => (
        <div key={c.id} className={`group flex items-center rounded ${active === c.id ? "bg-sky-500/10" : "hover:bg-white/[0.03]"}`}>
          <button data-testid={`conversation-${c.id}`} onClick={() => onSelect(c.id)} className="flex-1 text-left px-2.5 py-2 text-xs text-slate-300 truncate">{c.title}</button>
          <button data-testid={`delete-conversation-${c.id}`} onClick={() => onDelete(c.id)} className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-500 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button>
        </div>
      ))}
    </div>
  </aside>
);

export default function AgentWorkspace() {
  const { agentId } = useParams();
  const { call, getToken } = useApi();
  const { agentById, projectId, project } = useApp();
  const agent = agentById(agentId);
  const [convs, setConvs] = useState([]);
  const [cid, setCid] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [useRag, setUseRag] = useState(agentId === "rag_review");
  const endRef = useRef(null);

  const loadConvs = useCallback(async () => {
    const q = projectId ? `&project_id=${projectId}` : "";
    setConvs(await call("get", `/conversations?agent_id=${agentId}${q}`));
  }, [call, agentId, projectId]);

  useEffect(() => { setCid(null); setMessages([]); setUseRag(agentId === "rag_review"); loadConvs().catch(() => {}); }, [agentId, projectId, loadConvs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);

  const openConv = async (id) => { setCid(id); setMessages(await call("get", `/conversations/${id}/messages`)); };
  const deleteConv = async (id) => { await call("delete", `/conversations/${id}`); if (id === cid) { setCid(null); setMessages([]); } loadConvs(); };

  const patchLast = (fn) => setMessages((ms) => { const c = [...ms]; c[c.length - 1] = fn(c[c.length - 1]); return c; });

  const handleEvent = (ev) => {
    if (ev.type === "start") { setCid(ev.conversation_id); patchLast((m) => ({ ...m, sources: ev.sources })); }
    else if (ev.type === "status") patchLast((m) => ({ ...m, status: ev.text }));
    else if (ev.type === "plan") patchLast((m) => ({ ...m, plan: ev.plan, delegations: ev.plan.assignments.map((a) => ({ ...a, output: "", done: false })) }));
    else if (ev.type === "agent_delta") patchLast((m) => ({ ...m, delegations: m.delegations.map((d) => d.agent === ev.agent ? { ...d, output: d.output + ev.content } : d) }));
    else if (ev.type === "agent_done") patchLast((m) => ({ ...m, delegations: m.delegations.map((d) => d.agent === ev.agent ? { ...d, done: true } : d) }));
    else if (ev.type === "delta") patchLast((m) => ({ ...m, content: m.content + ev.content }));
    else if (ev.type === "done") patchLast((m) => ({ ...m, id: ev.message_id, streaming: false, learnings_applied: ev.learnings_applied, delegations: (m.delegations || []).map((d) => ({ ...d, done: true })) }));
    else if (ev.type === "error") patchLast((m) => ({ ...m, streaming: false, error: ev.text }));
  };

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput(""); setBusy(true);
    setMessages((ms) => [...ms, { role: "user", content: msg }, { role: "assistant", content: "", streaming: true, status: agentId === "orchestrator" ? "Orchestrator is planning..." : `${agent?.name} is working...` }]);
    try {
      await streamChat(await getToken(), agentId, { message: msg, conversation_id: cid, project_id: projectId || null, use_rag: useRag }, handleEvent);
      loadConvs();
    } catch (e) {
      patchLast((m) => ({ ...m, streaming: false, error: errMsg(e) }));
      toast.error(errMsg(e));
    } finally { setBusy(false); }
  };

  if (!agent) return agentById("orchestrator") ? <Navigate to="/agents" replace /> : null;

  return (
    <div className="flex h-[calc(100vh-3.5rem)]" data-testid={`agent-workspace-${agentId}`}>
      <ConversationList convs={convs} active={cid} onSelect={openConv} onNew={() => { setCid(null); setMessages([]); }} onDelete={deleteConv} />
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-4 md:px-8 py-4 border-b border-[#1E2D4A] flex items-center gap-4">
          <div className={`w-10 h-10 rounded border grid place-items-center shrink-0 ${AGENT_COLORS[agentId]}`}><AgentIcon name={agent.icon} className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h1 className="font-heading text-lg font-semibold text-slate-100" data-testid="agent-title">{agent.name}</h1>
            <p className="text-xs text-slate-400 truncate">{agent.scope}</p>
          </div>
          <div className="ml-auto hidden sm:block text-right">
            <div className="eyebrow">Context</div>
            <div className="text-xs text-slate-300" data-testid="agent-project-context">{project ? project.name : "General (no project)"}</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-thin px-4 md:px-8 py-6 space-y-5">
          {messages.length === 0 && (
            <div className="max-w-2xl fade-up" data-testid="agent-empty-state">
              <div className="eyebrow mb-3">Try asking</div>
              <div className="grid gap-2 stagger">
                {(SUGGESTIONS[agentId] || []).map((s, i) => (
                  <button key={s} data-testid={`suggestion-${i}`} onClick={() => send(s)} className="text-left panel px-4 py-3 text-sm text-slate-300 lift">{s}</button>
                ))}
              </div>
              {!project && <p className="mt-5 text-xs text-amber-400/80">Tip: select a project in the header so agents use your product, markets and tracker data.</p>}
            </div>
          )}
          {messages.map((m, i) => <MessageBubble key={m.id || i} m={m} onUpdate={(nm) => setMessages((ms) => ms.map((x) => x.id === nm.id ? nm : x))} />)}
          <div ref={endRef} />
        </div>

        <div className="border-t border-[#1E2D4A] px-4 md:px-8 py-4 bg-[#0B111C]">
          <div className="flex items-center gap-2 mb-2 text-xs text-slate-400">
            <Switch data-testid="rag-toggle" checked={useRag} onCheckedChange={setUseRag} disabled={agentId === "rag_review"} />
            <Database className="w-3.5 h-3.5" /> Ground answer in knowledge base (RAG)
          </div>
          <div className="flex gap-2 items-end">
            <Textarea data-testid="agent-chat-input" value={input} onChange={(e) => setInput(e.target.value)} rows={2}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={`Instruct the ${agent.short} agent... (Shift+Enter for new line)`}
              className="bg-[#0F172A] border-[#1E2D4A] text-sm resize-none" />
            <button data-testid="agent-chat-send-btn" onClick={() => send()} disabled={busy || !input.trim()}
              className="h-[60px] px-5 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-medium transition-colors inline-flex items-center gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

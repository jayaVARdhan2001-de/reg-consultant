import { useCallback, useEffect, useState } from "react";
import { Trash2, Plus, Lightbulb, Award } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { AgentBadge } from "@/components/AgentIcon";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LearnItem = ({ l, onDelete }) => {
  const { agentById } = useApp();
  const ex = l.type === "exemplar";
  return (
    <div className="panel p-4 lift" data-testid={`learning-item-${l.id}`}>
      <div className="flex items-center gap-2 flex-wrap">
        {ex ? <Award className="w-4 h-4 text-emerald-400" /> : <Lightbulb className="w-4 h-4 text-amber-400" />}
        <span className="text-xs font-medium text-slate-200">{ex ? "Approved exemplar" : "Learned rule"}</span>
        <AgentBadge agent={agentById(l.agent_id)} />
        <span className="text-[11px] font-mono text-slate-500">{l.source} · applied {l.applied_count || 0}×</span>
        <button data-testid={`delete-learning-${l.id}`} onClick={() => onDelete(l)} className="ml-auto p-1 text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
      {ex ? (
        <div className="mt-2">
          <p className="text-xs text-slate-400"><span className="text-slate-500">Request:</span> {l.prompt}</p>
          <p className="text-xs text-slate-300 mt-1.5 line-clamp-3 whitespace-pre-wrap">{l.content.replace(/[#*_`>|]/g, "").replace(/-{3,}/g, "")}</p>
        </div>
      ) : <p className="mt-2 text-sm text-slate-300">{l.text}</p>}
    </div>
  );
};

export default function Learning() {
  const { call } = useApi();
  const { meta } = useApp();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [agentId, setAgentId] = useState("orchestrator");
  const [text, setText] = useState("");

  const load = useCallback(async () => setItems(await call("get", `/learning${filter !== "all" ? `?agent_id=${filter}` : ""}`)), [call, filter]);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const add = async () => {
    try { await call("post", "/learning", { agent_id: agentId, text }); setText(""); toast.success("Rule added to agent memory"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const del = async (l) => { await call("delete", `/learning/${l.id}`); load(); };
  const rules = items.filter((i) => i.type === "guidance").length;

  return (
    <div className="p-4 md:p-8 lg:p-10 fade-up space-y-8" data-testid="learning-page">
      <div>
        <div className="eyebrow">Continuous Learning Memory</div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">What your agents have learned</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl">Approved outputs become exemplars retrieved for similar future requests. Corrections and comments become rules injected into every run of that agent.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="panel p-6 space-y-3">
          <h2 className="font-heading text-lg font-semibold text-slate-100">Teach a rule directly</h2>
          <Select value={agentId} onValueChange={setAgentId}>
            <SelectTrigger data-testid="learning-agent-select" className="bg-[#0B111C] border-[#1E2D4A]"><SelectValue /></SelectTrigger>
            <SelectContent className="bg-[#0F172A] border-[#1E2D4A]">{meta.agents.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
          </Select>
          <Textarea data-testid="learning-rule-input" value={text} onChange={(e) => setText(e.target.value)} rows={4} className="bg-[#0B111C] border-[#1E2D4A] text-sm" placeholder="e.g. Always include Arabic translation requirements for SFDA labelling." />
          <Button data-testid="learning-add-btn" disabled={!text.trim()} onClick={add} className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950"><Plus className="w-4 h-4 mr-1" />Add rule</Button>
          <div className="pt-3 grid grid-cols-2 gap-3 text-center">
            <div className="border border-[#1E2D4A] rounded p-3"><div className="font-heading text-2xl font-bold text-amber-300" data-testid="learning-rules-count">{rules}</div><div className="eyebrow mt-1">Rules</div></div>
            <div className="border border-[#1E2D4A] rounded p-3"><div className="font-heading text-2xl font-bold text-emerald-300" data-testid="learning-exemplars-count">{items.length - rules}</div><div className="eyebrow mt-1">Exemplars</div></div>
          </div>
        </section>
        <section className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap gap-1.5" data-testid="learning-filter">
            {[{ id: "all", short: "All agents" }, ...meta.agents].map((a) => (
              <button key={a.id} data-testid={`learning-filter-${a.id}`} onClick={() => setFilter(a.id)}
                className={`text-xs px-3 py-1.5 rounded border transition-colors ${filter === a.id ? "bg-sky-500/15 border-sky-500/50 text-sky-300" : "border-[#1E2D4A] text-slate-400 hover:text-slate-200"}`}>{a.short}</button>
            ))}
          </div>
          <div className="space-y-3 stagger">
            {items.length === 0 && <div className="panel p-8 text-sm text-slate-500" data-testid="learning-empty">Nothing learned yet. Approve, rate or correct agent outputs to build memory.</div>}
            {items.map((l) => <LearnItem key={l.id} l={l} onDelete={del} />)}
          </div>
        </section>
      </div>
    </div>
  );
}

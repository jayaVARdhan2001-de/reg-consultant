import { useState } from "react";
import { ChevronDown, Loader2, CheckCircle2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AgentBadge } from "@/components/AgentIcon";
import { Markdown } from "@/components/Markdown";

const Item = ({ d }) => {
  const { agentById } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-[#1E2D4A] rounded bg-[#0B111C]" data-testid={`delegation-${d.agent}`}>
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 px-3 py-2 text-left">
        <AgentBadge agent={agentById(d.agent)} />
        <span className="text-xs text-slate-400 truncate flex-1">{d.task}</span>
        {d.done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />}
        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-4 pb-3 max-h-80 overflow-y-auto scroll-thin border-t border-[#1E2D4A]"><Markdown>{d.output || "_working..._"}</Markdown></div>}
    </div>
  );
};

export const DelegationPanel = ({ plan, delegations }) => {
  if (!plan && !delegations?.length) return null;
  return (
    <div className="mb-4 space-y-2" data-testid="delegation-panel">
      <div className="eyebrow">Orchestrator delegation plan</div>
      {plan?.reasoning && <p className="text-xs text-slate-400 italic">{plan.reasoning}</p>}
      {delegations.map((d) => <Item key={d.agent} d={d} />)}
    </div>
  );
};

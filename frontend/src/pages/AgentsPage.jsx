import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AgentIcon, AGENT_COLORS } from "@/components/AgentIcon";

const CYCLE = ["strategy", "dossier", "query", "labelling", "pathway", "comms", "rag_review"];

export default function AgentsPage() {
  const { agentById } = useApp();
  const orch = agentById("orchestrator");
  return (
    <div className="p-4 md:p-8 lg:p-10 fade-up" data-testid="agents-page">
      <div className="eyebrow">Specialist Agents</div>
      <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">The regulatory cycle, agent by agent</h1>
      <p className="text-sm text-slate-400 mt-2 max-w-2xl">Each agent owns one stage of the cycle, learns from your approvals and corrections, and reports to the Orchestrator.</p>

      {orch && (
        <Link to="/agents/orchestrator" data-testid="agent-card-orchestrator" className="mt-8 panel p-6 flex items-center gap-5 lift border-sky-500/40">
          <div className={`w-12 h-12 rounded border grid place-items-center ${AGENT_COLORS.orchestrator}`}><AgentIcon name={orch.icon} className="w-6 h-6" /></div>
          <div className="flex-1">
            <div className="eyebrow text-sky-400">Main agent</div>
            <div className="font-heading text-lg font-semibold text-slate-100">{orch.name}</div>
            <p className="text-sm text-slate-400">{orch.scope}</p>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-500" />
        </Link>
      )}

      <div className="mt-6 grid sm:grid-cols-2 xl:grid-cols-3 gap-4 stagger">
        {CYCLE.map((id, i) => {
          const a = agentById(id);
          if (!a) return null;
          return (
            <Link key={id} to={`/agents/${id}`} data-testid={`agent-card-${id}`} className="panel p-6 lift group">
              <div className="flex items-center justify-between">
                <div className={`w-10 h-10 rounded border grid place-items-center ${AGENT_COLORS[id]}`}><AgentIcon name={a.icon} className="w-5 h-5" /></div>
                <span className="font-mono text-xs text-slate-600">0{i + 1}</span>
              </div>
              <div className="mt-4 font-heading font-semibold text-slate-100">{a.name}</div>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">{a.scope}</p>
              <div className="mt-4 text-xs text-sky-400 inline-flex items-center gap-1 group-hover:gap-2 transition-[gap]">Open workspace <ArrowRight className="w-3 h-3" /></div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

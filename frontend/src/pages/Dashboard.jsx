import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Briefcase, FileStack, Database, BrainCircuit, CalendarClock } from "lucide-react";
import { useApi } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { AgentIcon, AGENT_COLORS } from "@/components/AgentIcon";

const Stat = ({ icon: I, label, value, id }) => (
  <div className="panel p-5 lift" data-testid={`stat-${id}`}>
    <div className="flex items-center justify-between"><span className="eyebrow">{label}</span><I className="w-4 h-4 text-slate-500" /></div>
    <div className="mt-3 font-heading text-3xl font-bold text-slate-100">{value ?? "-"}</div>
  </div>
);

const StageBars = ({ byStage }) => {
  const max = Math.max(1, ...Object.values(byStage || {}));
  return (
    <div className="space-y-2.5">
      {Object.entries(byStage || {}).map(([s, n]) => (
        <div key={s} className="flex items-center gap-3 text-xs">
          <span className="w-36 shrink-0 text-slate-400 truncate">{s}</span>
          <div className="flex-1 h-2 bg-[#151F34] rounded overflow-hidden">
            <div className="h-full bg-sky-500/70 rounded transition-[width] duration-700" style={{ width: `${(n / max) * 100}%` }} />
          </div>
          <span className="w-6 text-right font-mono text-slate-300">{n}</span>
        </div>
      ))}
    </div>
  );
};

export default function Dashboard() {
  const { call } = useApi();
  const { meta, agentById } = useApp();
  const [d, setD] = useState(null);
  useEffect(() => { call("get", "/dashboard").then(setD).catch(() => {}); }, [call]);

  return (
    <div className="p-4 md:p-8 lg:p-10 space-y-8 fade-up" data-testid="dashboard-page">
      <div>
        <div className="eyebrow">Executive Dashboard</div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">Regulatory command centre</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl">Your multi-agent regulatory cycle at a glance - from filing strategy to approval.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 stagger">
        <Stat icon={Briefcase} label="Projects" value={d?.projects} id="projects" />
        <Stat icon={FileStack} label="Submissions" value={d?.submissions} id="submissions" />
        <Stat icon={Database} label="KB documents" value={d?.documents} id="documents" />
        <Stat icon={BrainCircuit} label="Learned items" value={d?.learnings} id="learnings" />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="panel p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-heading text-lg font-semibold text-slate-100">Agent network</h2>
            <Link to="/agents/orchestrator" data-testid="dash-open-orchestrator" className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">Open Orchestrator <ArrowUpRight className="w-3 h-3" /></Link>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 stagger">
            {meta.agents.map((a) => (
              <Link key={a.id} to={`/agents/${a.id}`} data-testid={`dash-agent-${a.id}`}
                className={`lift border rounded p-4 bg-[#0B111C] ${a.id === "orchestrator" ? "border-sky-500/50 sm:col-span-2 xl:col-span-4" : "border-[#1E2D4A]"}`}>
                <div className={`w-8 h-8 rounded border grid place-items-center ${AGENT_COLORS[a.id]}`}><AgentIcon name={a.icon} /></div>
                <div className="mt-3 text-sm font-medium text-slate-100">{a.name}</div>
                <div className="mt-2 flex gap-3 text-[11px] font-mono text-slate-500">
                  <span>{d?.agent_stats?.[a.id]?.runs ?? 0} runs</span>
                  <span>{d?.agent_stats?.[a.id]?.learnings ?? 0} learned</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <section className="panel p-6">
          <h2 className="font-heading text-lg font-semibold text-slate-100 mb-5">Submission pipeline</h2>
          <StageBars byStage={d?.by_stage} />
        </section>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="panel p-6" data-testid="dash-upcoming">
          <h2 className="font-heading text-lg font-semibold text-slate-100 mb-4 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-amber-400" />Upcoming target dates</h2>
          {!d?.upcoming?.length ? <p className="text-sm text-slate-500">No open submissions with target dates. <Link to="/tracker" className="text-sky-400">Add one in the tracker</Link>.</p> : (
            <ul className="divide-y divide-[#1E2D4A]">
              {d.upcoming.map((s) => (
                <li key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span><span className="font-mono text-sky-300 mr-2">{s.authority}</span>{s.submission_type}</span>
                  <span className="text-xs text-slate-400">{s.stage} · <span className="font-mono">{s.target_date}</span></span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel p-6" data-testid="dash-recent">
          <h2 className="font-heading text-lg font-semibold text-slate-100 mb-4">Recent agent activity</h2>
          {!d?.recent?.length ? <p className="text-sm text-slate-500">No agent runs yet. Start with the Orchestrator.</p> : (
            <ul className="divide-y divide-[#1E2D4A]">
              {d.recent.map((m) => (
                <li key={m.id} className="py-2.5 text-sm flex items-center gap-3">
                  <span className={`w-6 h-6 shrink-0 rounded border grid place-items-center ${AGENT_COLORS[m.agent_id]}`}><AgentIcon name={agentById(m.agent_id)?.icon} className="w-3 h-3" /></span>
                  <span className="truncate text-slate-300">{m.conversation_title || m.prompt}</span>
                  <span className="ml-auto text-[11px] font-mono text-slate-500 shrink-0">{new Date(m.created_at).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

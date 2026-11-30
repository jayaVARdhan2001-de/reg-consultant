import { Network, Compass, FolderTree, MessagesSquare, Tags, Route, Users, ScanSearch, Bot } from "lucide-react";

const ICONS = { Network, Compass, FolderTree, MessagesSquare, Tags, Route, Users, ScanSearch };

export const AGENT_COLORS = {
  orchestrator: "text-sky-300 bg-sky-500/10 border-sky-500/40",
  strategy: "text-indigo-300 bg-indigo-500/10 border-indigo-500/40",
  dossier: "text-cyan-300 bg-cyan-500/10 border-cyan-500/40",
  query: "text-emerald-300 bg-emerald-500/10 border-emerald-500/40",
  labelling: "text-amber-300 bg-amber-500/10 border-amber-500/40",
  pathway: "text-blue-300 bg-blue-500/10 border-blue-500/40",
  comms: "text-fuchsia-300 bg-fuchsia-500/10 border-fuchsia-500/40",
  rag_review: "text-rose-300 bg-rose-500/10 border-rose-500/40",
};

export const AgentIcon = ({ name, className = "w-4 h-4" }) => {
  const I = ICONS[name] || Bot;
  return <I className={className} strokeWidth={1.6} />;
};

export const AgentBadge = ({ agent }) => (
  <span className={`inline-flex items-center gap-1.5 border px-2 py-0.5 rounded text-[11px] font-mono uppercase tracking-wide ${AGENT_COLORS[agent?.id] || ""}`}>
    <AgentIcon name={agent?.icon} className="w-3 h-3" />
    {agent?.short}
  </span>
);

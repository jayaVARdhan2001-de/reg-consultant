import { NavLink, Outlet } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { LayoutDashboard, Network, Bot, Briefcase, KanbanSquare, Database, BrainCircuit, ShieldCheck } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NAV = [
  { to: "/", label: "Executive Dashboard", icon: LayoutDashboard, id: "dashboard", end: true },
  { to: "/agents/orchestrator", label: "Orchestrator Hub", icon: Network, id: "orchestrator" },
  { to: "/agents", label: "Specialist Agents", icon: Bot, id: "agents", end: true },
  { to: "/projects", label: "Projects", icon: Briefcase, id: "projects" },
  { to: "/tracker", label: "Submissions Tracker", icon: KanbanSquare, id: "tracker" },
  { to: "/knowledge", label: "Knowledge Base & RAG", icon: Database, id: "knowledge" },
  { to: "/learning", label: "Learning Memory", icon: BrainCircuit, id: "learning" },
];

const ProjectPicker = () => {
  const { projects, projectId, setProjectId } = useApp();
  return (
    <Select value={projectId || "none"} onValueChange={(v) => setProjectId(v === "none" ? "" : v)}>
      <SelectTrigger data-testid="header-project-select" className="w-64 h-9 bg-[#0F172A] border-[#1E2D4A] text-sm">
        <SelectValue placeholder="Select project" />
      </SelectTrigger>
      <SelectContent className="bg-[#0F172A] border-[#1E2D4A] text-slate-200">
        <SelectItem value="none">No project (general)</SelectItem>
        {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
};

export default function Layout() {
  const { project } = useApp();
  return (
    <div className="min-h-screen flex bg-[#090D14] text-slate-200">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-[#1E2D4A] bg-[#0B111C] sticky top-0 h-screen">
        <div className="px-5 py-6 flex items-center gap-2.5 border-b border-[#1E2D4A]">
          <div className="w-8 h-8 rounded bg-sky-500/15 border border-sky-500/40 grid place-items-center"><ShieldCheck className="w-4 h-4 text-sky-400" /></div>
          <div>
            <div className="font-heading font-bold tracking-tight text-slate-100">RegulAI</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">Regulatory Consultant</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-0.5">
          {NAV.map(({ to, label, icon: I, id, end }) => (
            <NavLink key={id} to={to} end={end} data-testid={`nav-${id}`}
              className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded text-sm transition-colors duration-150 ${isActive ? "bg-sky-500/10 text-sky-300 border-l-2 border-sky-400" : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.03] border-l-2 border-transparent"}`}>
              <I className="w-4 h-4" strokeWidth={1.6} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-[#1E2D4A] text-[11px] font-mono text-slate-500 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot" /> 8 agents online
        </div>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-[#090D14] border-b border-[#1E2D4A] flex items-center gap-4 px-4 md:px-8">
          <span className="text-[11px] font-mono uppercase tracking-widest text-slate-500 hidden sm:inline">Active project</span>
          <ProjectPicker />
          {project?.authorities?.length > 0 && (
            <div className="hidden lg:flex gap-1" data-testid="header-authorities">
              {project.authorities.slice(0, 6).map((a) => <span key={a} className="text-[10px] font-mono px-1.5 py-0.5 border border-[#1E2D4A] rounded text-slate-400">{a}</span>)}
            </div>
          )}
          <div className="ml-auto" data-testid="user-menu"><UserButton /></div>
        </header>
        <nav className="md:hidden flex overflow-x-auto gap-1 px-3 py-2 border-b border-[#1E2D4A] bg-[#0B111C]">
          {NAV.map(({ to, label, id, end }) => (
            <NavLink key={id} to={to} end={end} data-testid={`mnav-${id}`} className={({ isActive }) => `whitespace-nowrap text-xs px-3 py-1.5 rounded ${isActive ? "bg-sky-500/15 text-sky-300" : "text-slate-400"}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="flex-1 min-w-0"><Outlet /></main>
      </div>
    </div>
  );
}

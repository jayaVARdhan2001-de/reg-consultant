import { ShieldCheck } from "lucide-react";

const HERO = "https://images.unsplash.com/photo-1581093577421-f561a654a353?crop=entropy&cs=srgb&fm=jpg&q=85&w=1400";

export default function AuthShell({ children }) {
  return (
    <div className="min-h-screen flex bg-[#090D14]">
      <div className="hidden lg:flex w-1/2 relative overflow-hidden border-r border-[#1E2D4A]">
        <img src={HERO} alt="Pharmaceutical laboratory" className="absolute inset-0 w-full h-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090D14] via-[#090D14]/70 to-transparent" />
        <div className="relative z-10 flex flex-col justify-end p-14 max-w-xl fade-up">
          <div className="flex items-center gap-2 mb-8">
            <ShieldCheck className="w-6 h-6 text-sky-400" />
            <span className="font-heading font-bold text-xl text-slate-100">RegulAI</span>
          </div>
          <h1 className="font-heading text-4xl xl:text-5xl font-bold tracking-tight text-slate-100 leading-tight">
            Eight AI agents.<br />One regulatory cycle.
          </h1>
          <p className="mt-5 text-slate-400 text-base leading-relaxed">
            Strategy, dossier, labelling, queries, pathway tracking, team communication and RAG dossier review -
            supervised by an orchestrator that learns from every review you give.
          </p>
          <div className="mt-8 flex flex-wrap gap-2 font-mono text-[11px] text-slate-400">
            {["FDA", "EMA", "MHRA", "CDSCO", "SFDA", "GCC", "SAHPRA", "HSA", "BPOM"].map((a) => (
              <span key={a} className="px-2 py-1 border border-[#1E2D4A] rounded bg-[#0F172A]/70">{a}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6" data-testid="auth-panel">{children}</div>
    </div>
  );
}

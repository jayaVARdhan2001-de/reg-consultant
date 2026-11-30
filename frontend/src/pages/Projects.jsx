import { useState } from "react";
import { Plus, Pencil, Trash2, Check } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const EMPTY = { name: "", product_type: "Human medicine", product_name: "", active_ingredient: "", dosage_form: "", therapeutic_area: "", authorities: [], description: "" };
const F = ({ label, children }) => <label className="block"><span className="eyebrow">{label}</span><div className="mt-1.5">{children}</div></label>;
const inputCls = "bg-[#0B111C] border-[#1E2D4A]";

const ProjectForm = ({ initial, onClose, onSaved }) => {
  const { call } = useApi();
  const { meta } = useApp();
  const [f, setF] = useState(initial || EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target ? e.target.value : e });
  const toggle = (code) => setF({ ...f, authorities: f.authorities.includes(code) ? f.authorities.filter((a) => a !== code) : [...f.authorities, code] });
  const save = async () => {
    setBusy(true);
    try {
      const p = initial?.id ? await call("put", `/projects/${initial.id}`, f) : await call("post", "/projects", f);
      toast.success("Project saved"); onSaved(p);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <F label="Project name"><Input data-testid="project-name-input" value={f.name} onChange={set("name")} className={inputCls} placeholder="e.g. Metformin XR - GCC & ASEAN launch" /></F>
      <div className="grid sm:grid-cols-2 gap-4">
        <F label="Product type">
          <Select value={f.product_type} onValueChange={set("product_type")}>
            <SelectTrigger data-testid="project-type-select" className={inputCls}><SelectValue /></SelectTrigger>
            <SelectContent className="bg-[#0F172A] border-[#1E2D4A]">{meta.product_types.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </F>
        <F label="Product / brand name"><Input data-testid="project-product-input" value={f.product_name} onChange={set("product_name")} className={inputCls} /></F>
        <F label="Active ingredient / device"><Input data-testid="project-ingredient-input" value={f.active_ingredient} onChange={set("active_ingredient")} className={inputCls} /></F>
        <F label="Dosage form / device class"><Input data-testid="project-form-input" value={f.dosage_form} onChange={set("dosage_form")} className={inputCls} /></F>
      </div>
      <F label="Therapeutic area"><Input data-testid="project-ta-input" value={f.therapeutic_area} onChange={set("therapeutic_area")} className={inputCls} /></F>
      <F label="Target authorities">
        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto scroll-thin">
          {meta.authorities.map((a) => {
            const on = f.authorities.includes(a.code);
            return (
              <button key={a.code} type="button" title={`${a.name} (${a.region})`} data-testid={`authority-chip-${a.code}`} onClick={() => toggle(a.code)}
                className={`text-xs font-mono px-2 py-1 rounded border inline-flex items-center gap-1 transition-colors ${on ? "bg-sky-500/15 border-sky-500/50 text-sky-300" : "border-[#1E2D4A] text-slate-400 hover:text-slate-200"}`}>
                {on && <Check className="w-3 h-3" />}{a.code}<span className="text-slate-500 font-sans">· {a.region}</span>
              </button>
            );
          })}
        </div>
      </F>
      <F label="Notes"><Textarea data-testid="project-notes-input" value={f.description} onChange={set("description")} rows={3} className={inputCls} placeholder="Reference approvals, MAH, local agents, launch goals..." /></F>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} data-testid="project-cancel-btn">Cancel</Button>
        <Button data-testid="project-save-btn" disabled={busy || !f.name.trim()} onClick={save} className="bg-sky-500 hover:bg-sky-400 text-slate-950">Save project</Button>
      </div>
    </div>
  );
};

export default function Projects() {
  const { call } = useApi();
  const { projects, refreshProjects, projectId, setProjectId } = useApp();
  const [editing, setEditing] = useState(null);

  const remove = async (p) => {
    if (!window.confirm(`Delete project "${p.name}" and its tracker entries?`)) return;
    await call("delete", `/projects/${p.id}`);
    if (projectId === p.id) setProjectId("");
    refreshProjects();
  };

  return (
    <div className="p-4 md:p-8 lg:p-10 fade-up" data-testid="projects-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Projects</div>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">Products & target markets</h1>
          <p className="text-sm text-slate-400 mt-2">Every agent uses the active project as context.</p>
        </div>
        <Button data-testid="new-project-btn" onClick={() => setEditing(EMPTY)} className="bg-sky-500 hover:bg-sky-400 text-slate-950"><Plus className="w-4 h-4 mr-1" />New project</Button>
      </div>

      <div className="mt-8 grid md:grid-cols-2 xl:grid-cols-3 gap-4 stagger">
        {projects.length === 0 && <div className="panel p-8 text-sm text-slate-400 md:col-span-2 xl:col-span-3" data-testid="projects-empty">No projects yet. Create one to give the agents product and market context.</div>}
        {projects.map((p) => (
          <div key={p.id} className={`panel p-6 lift ${projectId === p.id ? "border-sky-500/50" : ""}`} data-testid={`project-card-${p.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="eyebrow">{p.product_type}</div>
                <div className="font-heading font-semibold text-slate-100 mt-1">{p.name}</div>
              </div>
              <div className="flex gap-1">
                <button data-testid={`edit-project-${p.id}`} onClick={() => setEditing(p)} className="p-1.5 text-slate-500 hover:text-sky-300"><Pencil className="w-3.5 h-3.5" /></button>
                <button data-testid={`delete-project-${p.id}`} onClick={() => remove(p)} className="p-1.5 text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <p className="text-sm text-slate-400 mt-2">{[p.product_name, p.active_ingredient, p.dosage_form].filter(Boolean).join(" · ") || "No product details"}</p>
            <div className="mt-3 flex flex-wrap gap-1">{p.authorities.map((a) => <span key={a} className="text-[10px] font-mono px-1.5 py-0.5 border border-[#1E2D4A] rounded text-slate-400">{a}</span>)}</div>
            <button data-testid={`activate-project-${p.id}`} onClick={() => setProjectId(p.id)} disabled={projectId === p.id}
              className="mt-5 text-xs text-sky-400 hover:text-sky-300 disabled:text-emerald-400">{projectId === p.id ? "● Active project" : "Set as active project"}</button>
          </div>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="bg-[#0F172A] border-[#1E2D4A] max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="project-dialog">
          <DialogHeader><DialogTitle className="font-heading text-slate-100">{editing?.id ? "Edit project" : "New project"}</DialogTitle></DialogHeader>
          {editing && <ProjectForm initial={editing} onClose={() => setEditing(null)} onSaved={(p) => { setEditing(null); refreshProjects(); if (!projectId) setProjectId(p.id); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

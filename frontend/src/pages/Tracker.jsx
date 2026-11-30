import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, LayoutGrid, Table2 } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const inputCls = "bg-[#0B111C] border-[#1E2D4A]";
const STAGE_COLOR = {
  Approved: "text-emerald-300 border-emerald-500/40 bg-emerald-500/10",
  "Rejected / Withdrawn": "text-rose-300 border-rose-500/40 bg-rose-500/10",
  "Query Received": "text-amber-300 border-amber-500/40 bg-amber-500/10",
};
const StageBadge = ({ s }) => <span className={`text-[11px] px-2 py-0.5 rounded border whitespace-nowrap ${STAGE_COLOR[s] || "text-sky-300 border-sky-500/40 bg-sky-500/10"}`}>{s}</span>;
const F = ({ label, children }) => <label className="block"><span className="eyebrow">{label}</span><div className="mt-1.5">{children}</div></label>;
const Sel = ({ value, onChange, items, testid }) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger data-testid={testid} className={inputCls}><SelectValue placeholder="Select" /></SelectTrigger>
    <SelectContent className="bg-[#0F172A] border-[#1E2D4A] max-h-72">{items.map((i) => <SelectItem key={i.v} value={i.v}>{i.l}</SelectItem>)}</SelectContent>
  </Select>
);

const SubForm = ({ initial, onSaved, onClose }) => {
  const { call } = useApi();
  const { meta, projects } = useApp();
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const save = async () => {
    try {
      initial.id ? await call("put", `/submissions/${initial.id}`, f) : await call("post", "/submissions", f);
      toast.success("Tracker updated"); onSaved();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <F label="Project"><Sel testid="sub-project-select" value={f.project_id} onChange={set("project_id")} items={projects.map((p) => ({ v: p.id, l: p.name }))} /></F>
        <F label="Authority"><Sel testid="sub-authority-select" value={f.authority} onChange={set("authority")} items={meta.authorities.map((a) => ({ v: a.code, l: `${a.code} - ${a.region}` }))} /></F>
        <F label="Submission type"><Input data-testid="sub-type-input" value={f.submission_type} onChange={set("submission_type")} className={inputCls} placeholder="Initial MAA, Variation Type II, 510(k)..." /></F>
        <F label="Pathway"><Input data-testid="sub-pathway-input" value={f.pathway} onChange={set("pathway")} className={inputCls} placeholder="DCP, 505(b)(2), Abridged..." /></F>
        <F label="Stage"><Sel testid="sub-stage-select" value={f.stage} onChange={set("stage")} items={meta.stages.map((s) => ({ v: s, l: s }))} /></F>
        <F label="Reference no."><Input data-testid="sub-ref-input" value={f.reference_no} onChange={set("reference_no")} className={inputCls} /></F>
        <F label="Submission date"><Input data-testid="sub-date-input" type="date" value={f.submission_date} onChange={set("submission_date")} className={inputCls} /></F>
        <F label="Target / response due"><Input data-testid="sub-target-input" type="date" value={f.target_date} onChange={set("target_date")} className={inputCls} /></F>
      </div>
      <F label="Owner"><Input data-testid="sub-owner-input" value={f.owner} onChange={set("owner")} className={inputCls} placeholder="RA lead / local agent" /></F>
      <F label="Notes"><Textarea data-testid="sub-notes-input" value={f.notes} onChange={set("notes")} rows={3} className={inputCls} /></F>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} data-testid="sub-cancel-btn">Cancel</Button>
        <Button data-testid="sub-save-btn" disabled={!f.project_id || !f.authority} onClick={save} className="bg-sky-500 hover:bg-sky-400 text-slate-950">Save</Button>
      </div>
    </div>
  );
};

export default function Tracker() {
  const { call } = useApi();
  const { meta, projectId, projects } = useApp();
  const [subs, setSubs] = useState([]);
  const [view, setView] = useState("table");
  const [scope, setScope] = useState("project");
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    const q = scope === "project" && projectId ? `?project_id=${projectId}` : "";
    setSubs(await call("get", `/submissions${q}`));
  }, [call, scope, projectId]);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const blank = { project_id: projectId || projects[0]?.id || "", authority: "", pathway: "", submission_type: "Initial MAA", stage: "Planning", reference_no: "", submission_date: "", target_date: "", owner: "", notes: "" };
  const pname = (id) => projects.find((p) => p.id === id)?.name || "-";
  const remove = async (s) => { if (window.confirm("Delete this submission?")) { await call("delete", `/submissions/${s.id}`); load(); } };
  const Actions = ({ s }) => (
    <div className="flex gap-1">
      <button data-testid={`edit-sub-${s.id}`} onClick={() => setEditing(s)} className="p-1 text-slate-500 hover:text-sky-300"><Pencil className="w-3.5 h-3.5" /></button>
      <button data-testid={`delete-sub-${s.id}`} onClick={() => remove(s)} className="p-1 text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
    </div>
  );

  return (
    <div className="p-4 md:p-8 lg:p-10 fade-up" data-testid="tracker-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Submissions Tracker</div>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">Regulatory tracker</h1>
          <p className="text-sm text-slate-400 mt-2">The Pathway & Tracker agent reads this live data in every run.</p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex border border-[#1E2D4A] rounded overflow-hidden text-xs">
            <button data-testid="scope-project-btn" onClick={() => setScope("project")} className={`px-3 py-2 ${scope === "project" ? "bg-sky-500/15 text-sky-300" : "text-slate-400"}`}>Active project</button>
            <button data-testid="scope-all-btn" onClick={() => setScope("all")} className={`px-3 py-2 ${scope === "all" ? "bg-sky-500/15 text-sky-300" : "text-slate-400"}`}>All</button>
          </div>
          <div className="flex border border-[#1E2D4A] rounded overflow-hidden">
            <button data-testid="view-table-btn" onClick={() => setView("table")} className={`p-2 ${view === "table" ? "bg-sky-500/15 text-sky-300" : "text-slate-400"}`}><Table2 className="w-4 h-4" /></button>
            <button data-testid="view-kanban-btn" onClick={() => setView("kanban")} className={`p-2 ${view === "kanban" ? "bg-sky-500/15 text-sky-300" : "text-slate-400"}`}><LayoutGrid className="w-4 h-4" /></button>
          </div>
          <Button data-testid="new-submission-btn" disabled={!projects.length} onClick={() => setEditing(blank)} className="bg-sky-500 hover:bg-sky-400 text-slate-950"><Plus className="w-4 h-4 mr-1" />Add submission</Button>
        </div>
      </div>
      {!projects.length && <p className="mt-6 text-sm text-amber-400/80">Create a project first to start tracking submissions.</p>}

      {view === "table" ? (
        <div className="mt-8 panel overflow-x-auto" data-testid="tracker-table">
          <table className="w-full text-sm">
            <thead className="text-left eyebrow border-b border-[#1E2D4A]">
              <tr>{["Authority", "Project", "Type", "Pathway", "Stage", "Ref", "Submitted", "Target", "Owner", ""].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]">
              {subs.length === 0 && <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-500">No submissions tracked yet.</td></tr>}
              {subs.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.02]" data-testid={`sub-row-${s.id}`}>
                  <td className="px-4 py-3 font-mono text-sky-300">{s.authority}</td>
                  <td className="px-4 py-3 text-slate-300">{pname(s.project_id)}</td>
                  <td className="px-4 py-3">{s.submission_type}</td>
                  <td className="px-4 py-3 text-slate-400">{s.pathway || "-"}</td>
                  <td className="px-4 py-3"><StageBadge s={s.stage} /></td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{s.reference_no || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.submission_date || "-"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.target_date || "-"}</td>
                  <td className="px-4 py-3 text-slate-400">{s.owner || "-"}</td>
                  <td className="px-4 py-3"><Actions s={s} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-8 flex gap-3 overflow-x-auto scroll-thin pb-4" data-testid="tracker-kanban">
          {meta.stages.map((st) => (
            <div key={st} className="w-64 shrink-0 panel p-3">
              <div className="flex items-center justify-between mb-3"><span className="text-xs font-medium text-slate-300">{st}</span><span className="font-mono text-[11px] text-slate-500">{subs.filter((s) => s.stage === st).length}</span></div>
              <div className="space-y-2">
                {subs.filter((s) => s.stage === st).map((s) => (
                  <div key={s.id} className="bg-[#0B111C] border border-[#1E2D4A] rounded p-3 lift" data-testid={`kanban-card-${s.id}`}>
                    <div className="flex justify-between"><span className="font-mono text-xs text-sky-300">{s.authority}</span><Actions s={s} /></div>
                    <div className="text-sm text-slate-200 mt-1">{s.submission_type}</div>
                    <div className="text-[11px] text-slate-500 mt-1">{pname(s.project_id)}{s.target_date && ` · due ${s.target_date}`}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="bg-[#0F172A] border-[#1E2D4A] max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="submission-dialog">
          <DialogHeader><DialogTitle className="font-heading text-slate-100">{editing?.id ? "Edit submission" : "New submission"}</DialogTitle></DialogHeader>
          {editing && <SubForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

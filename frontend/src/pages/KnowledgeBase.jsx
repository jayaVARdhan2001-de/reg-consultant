import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, FileText, Trash2, Download, Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CATEGORIES = ["Dossier", "Guideline", "Labelling", "Query / Correspondence", "Other"];
const inputCls = "bg-[#0B111C] border-[#1E2D4A]";

const UploadPanel = ({ onDone }) => {
  const { call } = useApi();
  const { project } = useApp();
  const [category, setCategory] = useState("Dossier");
  const [scope, setScope] = useState("project");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const upload = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file); fd.append("category", category);
      fd.append("project_id", scope === "project" && project ? project.id : "");
      try { const d = await call("post", "/documents", fd); toast.success(`${file.name}: ${d.chunk_count} chunks vectorised`); }
      catch (e) { toast.error(`${file.name}: ${errMsg(e)}`); }
    }
    setBusy(false); ref.current.value = ""; onDone();
  };
  return (
    <section className="panel p-6">
      <h2 className="font-heading text-lg font-semibold text-slate-100">Add to knowledge base</h2>
      <p className="text-xs text-slate-400 mt-1">PDF, DOCX, TXT or MD. Text is chunked and indexed for retrieval by every agent.</p>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger data-testid="doc-category-select" className={inputCls}><SelectValue /></SelectTrigger>
          <SelectContent className="bg-[#0F172A] border-[#1E2D4A]">{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger data-testid="doc-scope-select" className={inputCls}><SelectValue /></SelectTrigger>
          <SelectContent className="bg-[#0F172A] border-[#1E2D4A]">
            <SelectItem value="project" disabled={!project}>{project ? `Project: ${project.name}` : "Project (none active)"}</SelectItem>
            <SelectItem value="global">Global (all projects)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <label className="mt-4 flex flex-col items-center justify-center gap-2 border border-dashed border-[#2B4170] rounded py-10 cursor-pointer hover:border-sky-500/60 hover:bg-sky-500/[0.03] transition-colors" data-testid="doc-dropzone">
        {busy ? <Loader2 className="w-6 h-6 text-sky-400 animate-spin" /> : <Upload className="w-6 h-6 text-slate-500" />}
        <span className="text-sm text-slate-300">{busy ? "Extracting & indexing..." : "Click to select files"}</span>
        <input ref={ref} data-testid="doc-upload-input" type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden" disabled={busy} onChange={(e) => upload([...e.target.files])} />
      </label>
    </section>
  );
};

const SearchPanel = () => {
  const { call } = useApi();
  const { projectId } = useApp();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState(null);
  const run = async () => {
    if (!q.trim()) return;
    try { setHits(await call("post", "/rag/search", { query: q, project_id: projectId || null, k: 8 })); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <section className="panel p-6">
      <h2 className="font-heading text-lg font-semibold text-slate-100">Semantic retrieval test</h2>
      <div className="flex gap-2 mt-4">
        <Input data-testid="rag-search-input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()} className={inputCls} placeholder="e.g. shelf life storage conditions" />
        <Button data-testid="rag-search-btn" onClick={run} className="bg-sky-500 hover:bg-sky-400 text-slate-950"><Search className="w-4 h-4" /></Button>
      </div>
      {hits && (
        <div className="mt-4 space-y-2 max-h-96 overflow-y-auto scroll-thin" data-testid="rag-results">
          {hits.length === 0 && <p className="text-sm text-slate-500">No matching chunks.</p>}
          {hits.map((h) => (
            <div key={h.ref} className="border border-[#1E2D4A] rounded p-3 bg-[#0B111C]">
              <div className="flex justify-between text-[11px] font-mono text-slate-400"><span>[{h.ref}] {h.filename} · chunk {h.idx}</span><span className="text-sky-300">{(h.score * 100).toFixed(1)}%</span></div>
              <p className="text-xs text-slate-300 mt-1.5 line-clamp-4">{h.text}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default function KnowledgeBase() {
  const { call } = useApi();
  const { projects } = useApp();
  const [docs, setDocs] = useState([]);
  const load = useCallback(async () => setDocs(await call("get", "/documents")), [call]);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const dl = async (d) => {
    const blob = await call("get", `/documents/${d.id}/download`, undefined, { responseType: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = d.filename; a.click(); URL.revokeObjectURL(url);
  };
  const remove = async (d) => { if (window.confirm(`Remove ${d.filename} from the knowledge base?`)) { await call("delete", `/documents/${d.id}`); load(); } };

  return (
    <div className="p-4 md:p-8 lg:p-10 fade-up space-y-8" data-testid="knowledge-page">
      <div>
        <div className="eyebrow">Knowledge Base & RAG</div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 mt-2">Vector dossier library</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl">Upload dossiers, guidelines and correspondence. Agents retrieve the most relevant chunks and cite them as [S1], [S2]...</p>
      </div>
      <div className="grid lg:grid-cols-2 gap-6"><UploadPanel onDone={load} /><SearchPanel /></div>
      <section className="panel overflow-x-auto" data-testid="documents-table">
        <table className="w-full text-sm">
          <thead className="eyebrow text-left border-b border-[#1E2D4A]"><tr>{["Document", "Category", "Scope", "Chunks", "Size", "Added", ""].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#1E2D4A]">
            {docs.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No documents yet.</td></tr>}
            {docs.map((d) => (
              <tr key={d.id} data-testid={`doc-row-${d.id}`} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 flex items-center gap-2 text-slate-200"><FileText className="w-4 h-4 text-slate-500" />{d.filename}</td>
                <td className="px-4 py-3 text-slate-400">{d.category}</td>
                <td className="px-4 py-3 text-slate-400">{d.project_id ? projects.find((p) => p.id === d.project_id)?.name || "Project" : "Global"}</td>
                <td className="px-4 py-3 font-mono">{d.chunk_count}</td>
                <td className="px-4 py-3 font-mono text-xs">{(d.size / 1024).toFixed(0)} KB</td>
                <td className="px-4 py-3 font-mono text-xs">{new Date(d.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-3 flex gap-1">
                  <button data-testid={`download-doc-${d.id}`} onClick={() => dl(d)} className="p-1 text-slate-500 hover:text-sky-300"><Download className="w-3.5 h-3.5" /></button>
                  <button data-testid={`delete-doc-${d.id}`} onClick={() => remove(d)} className="p-1 text-slate-500 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

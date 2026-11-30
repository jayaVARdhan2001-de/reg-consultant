import { createContext, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { API, useApi } from "@/lib/api";

const Ctx = createContext(null);

export function AppProvider({ children }) {
  const { call } = useApi();
  const [meta, setMeta] = useState({ agents: [], authorities: [], product_types: [], stages: [] });
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectIdState] = useState(localStorage.getItem("regulai_project") || "");

  const setProjectId = (id) => {
    localStorage.setItem("regulai_project", id || "");
    setProjectIdState(id || "");
  };

  const refreshProjects = useCallback(async () => {
    const list = await call("get", "/projects");
    setProjects(list);
    return list;
  }, [call]);

  useEffect(() => {
    axios.get(`${API}/meta`).then((r) => setMeta(r.data));
    refreshProjects().then((list) => {
      const saved = localStorage.getItem("regulai_project");
      if (saved && !list.find((p) => p.id === saved)) setProjectId("");
    }).catch(() => {});
  }, [refreshProjects]);

  const project = projects.find((p) => p.id === projectId) || null;
  const agentById = (id) => meta.agents.find((a) => a.id === id);

  return (
    <Ctx.Provider value={{ meta, projects, project, projectId, setProjectId, refreshProjects, agentById }}>
      {children}
    </Ctx.Provider>
  );
}

export const useApp = () => useContext(Ctx);

import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Show, SignIn, SignUp } from "@clerk/react";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { AppProvider } from "@/context/AppContext";
import Layout from "@/components/Layout";
import AuthShell from "@/pages/AuthShell";
import Dashboard from "@/pages/Dashboard";
import AgentsPage from "@/pages/AgentsPage";
import AgentWorkspace from "@/pages/AgentWorkspace";
import Projects from "@/pages/Projects";
import Tracker from "@/pages/Tracker";
import KnowledgeBase from "@/pages/KnowledgeBase";
import Learning from "@/pages/Learning";

const Protected = () => (
  <>
    <Show when="signed-in"><AppProvider><Layout /></AppProvider></Show>
    <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
  </>
);

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <ClerkAuthProvider>
          <Routes>
            <Route path="/sign-in/*" element={<AuthShell><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthShell>} />
            <Route path="/sign-up/*" element={<AuthShell><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthShell>} />
            <Route element={<Protected />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/agents" element={<AgentsPage />} />
              <Route path="/agents/:agentId" element={<AgentWorkspace />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/tracker" element={<Tracker />} />
              <Route path="/knowledge" element={<KnowledgeBase />} />
              <Route path="/learning" element={<Learning />} />
            </Route>
          </Routes>
        </ClerkAuthProvider>
      </BrowserRouter>
      <Toaster theme="dark" position="bottom-right" />
    </div>
  );
}

export default App;

# RegulAI – Regulatory Consultant (PRD)

## Original problem statement
Build a regulatory consultant app performing end-to-end regulatory activities: strategy selection for filing/introduction; country-specific dossier preparation; draft responses to queries for local agent & customer; NRA-specific SmPC, PIL & labelling; pathway selection + regulatory submission tracker; cross-functional communication; RAG/vector-based dossier review. Each function handled by an integrated AI agent, with one main agent supervising the others. Agents must be self-learning. User asked for a GitHub link at the end.

## User choices
- LLM: Claude Opus 5.5 (`claude-opus-5-5`) via Emergent LLM key
- Products: human medicines, medical devices, combination
- Sign-in: email magic link (Emergent-managed Clerk, `email_link`)
- Learning: from feedback/approved outputs + uploaded documents
- Authorities: FDA, EMA, MHRA, CDSCO, SFDA, GCC, UAE, SAHPRA, NAFDAC, PPB, AMA/AVAREF, HSA, BPOM, NPRA, TFDA, PFDA, DAV

## Architecture
- FastAPI + MongoDB; `agents.py` (8 agent prompts + authority catalog), `rag.py` (PDF/DOCX/TXT extraction, word chunking, TF-IDF vector ranking), `clerk_auth.py`
- Orchestrator: plan (JSON) → parallel specialist streams → streamed synthesis (SSE with keepalive)
- Self-learning: approved/≥4★ outputs → exemplars (retrieved by similarity); comments/rejections/manual rules → guidance injected into the agent's system prompt; applied_count tracked
- Files in Emergent Object Storage; chunks in Mongo
- React (dark, Plus Jakarta Sans / IBM Plex Sans), pages: Dashboard, Orchestrator Hub, Specialist Agents, Agent Workspace, Projects, Tracker (table/kanban), Knowledge Base & RAG, Learning Memory

## Implemented (2026-11-30)
- All above; tested iteration_1 (backend 17/18 → fixed submission project re-validation, project delete cascade to docs/chunks, guidance de-dup, word-boundary chunking, toast position)

## Backlog
- P1: Export deliverables to DOCX/PDF; deadline email reminders; true embedding vector DB
- P1: Team sharing / multi-user projects with roles
- P2: Version history of labelling documents, side-by-side CCDS diff

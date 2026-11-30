import asyncio
import json
import logging
import os
import re
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import requests
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router, require_user
    from backend.agents import AGENTS, AUTHORITIES, BASE, PRODUCT_TYPES, SPECIALISTS
    from backend import rag
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router, require_user
    from agents import AGENTS, AUTHORITIES, BASE, PRODUCT_TYPES, SPECIALISTS
    import rag

from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
LLM_KEY = os.environ['EMERGENT_LLM_KEY']
MODEL = ("anthropic", "claude-opus-5-5")
APP_NAME = "regulai"

INDEXES: dict[str, list[IndexModel]] = {
    "projects": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "submissions": [IndexModel([("user_id", ASCENDING), ("project_id", ASCENDING)], name="user_project")],
    "conversations": [IndexModel([("user_id", ASCENDING), ("agent_id", ASCENDING), ("updated_at", DESCENDING)], name="user_agent")],
    "messages": [IndexModel([("conversation_id", ASCENDING), ("created_at", ASCENDING)], name="conv_created"),
                 IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "learnings": [IndexModel([("user_id", ASCENDING), ("agent_id", ASCENDING), ("type", ASCENDING)], name="user_agent_type")],
    "documents": [IndexModel([("user_id", ASCENDING), ("is_deleted", ASCENDING)], name="user_deleted")],
    "chunks": [IndexModel([("user_id", ASCENDING), ("doc_id", ASCENDING)], name="user_doc")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
api = APIRouter(prefix="/api")


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


# ---------------- Object storage ----------------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
storage_key = None


def init_storage(force: bool = False):
    global storage_key
    if storage_key and not force:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": LLM_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": init_storage(), "Content-Type": content_type}, data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------------- Models ----------------
class ProjectIn(BaseModel):
    name: str
    product_type: str = "Human medicine"
    product_name: str = ""
    active_ingredient: str = ""
    dosage_form: str = ""
    therapeutic_area: str = ""
    authorities: List[str] = []
    description: str = ""


class SubmissionIn(BaseModel):
    project_id: str
    authority: str
    pathway: str = ""
    submission_type: str = "Initial MAA"
    stage: str = "Planning"
    reference_no: str = ""
    submission_date: str = ""
    target_date: str = ""
    owner: str = ""
    notes: str = ""


class ChatIn(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    project_id: Optional[str] = None
    use_rag: bool = True


class FeedbackIn(BaseModel):
    rating: Optional[int] = None
    status: Optional[str] = None  # approved | rejected
    comment: str = ""


class GuidanceIn(BaseModel):
    agent_id: str
    text: str


class SearchIn(BaseModel):
    query: str
    project_id: Optional[str] = None
    k: int = 6


STAGES = ["Planning", "Dossier Preparation", "Submitted", "Validation", "Under Review",
          "Query Received", "Response Submitted", "Approved", "Rejected / Withdrawn"]


# ---------------- Meta / dashboard ----------------
@api.get("/")
async def root():
    return {"message": "RegulAI API"}


@api.get("/meta")
async def meta():
    agents = [{"id": k, **{f: v[f] for f in ("name", "short", "icon", "scope")}} for k, v in AGENTS.items()]
    return {"agents": agents, "authorities": AUTHORITIES, "product_types": PRODUCT_TYPES, "stages": STAGES}


@api.get("/dashboard")
async def dashboard(user: dict = Depends(require_user)):
    uid = user["user_id"]
    q = {"user_id": uid}
    subs = await db.submissions.find(q, {"_id": 0}).to_list(2000)
    by_stage = {s: 0 for s in STAGES}
    for s in subs:
        by_stage[s.get("stage", "Planning")] = by_stage.get(s.get("stage", "Planning"), 0) + 1
    agent_stats = {}
    for a in AGENTS:
        agent_stats[a] = {
            "runs": await db.messages.count_documents({"user_id": uid, "agent_id": a, "role": "assistant"}),
            "learnings": await db.learnings.count_documents({"user_id": uid, "agent_id": a}),
        }
    recent = await db.messages.find({"user_id": uid, "role": "assistant"}, {"_id": 0, "content": 0, "delegations": 0, "sources": 0}) \
        .sort("created_at", -1).limit(8).to_list(8)
    return {
        "projects": await db.projects.count_documents(q),
        "submissions": len(subs),
        "documents": await db.documents.count_documents({**q, "is_deleted": False}),
        "learnings": await db.learnings.count_documents(q),
        "by_stage": by_stage,
        "agent_stats": agent_stats,
        "recent": recent,
        "upcoming": sorted([s for s in subs if s.get("target_date") and s.get("stage") not in ("Approved", "Rejected / Withdrawn")],
                           key=lambda s: s["target_date"])[:6],
    }


# ---------------- Projects ----------------
@api.get("/projects")
async def list_projects(user: dict = Depends(require_user)):
    return await db.projects.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/projects")
async def create_project(body: ProjectIn, user: dict = Depends(require_user)):
    doc = {**body.model_dump(), "id": new_id(), "user_id": user["user_id"], "created_at": now()}
    await db.projects.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/projects/{pid}")
async def update_project(pid: str, body: ProjectIn, user: dict = Depends(require_user)):
    res = await db.projects.find_one_and_update({"id": pid, "user_id": user["user_id"]}, {"$set": body.model_dump()},
                                                projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(404, "Not found")
    return res


@api.delete("/projects/{pid}")
async def delete_project(pid: str, user: dict = Depends(require_user)):
    if (await db.projects.delete_one({"id": pid, "user_id": user["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    uid = user["user_id"]
    await db.submissions.delete_many({"project_id": pid, "user_id": uid})
    await db.documents.update_many({"project_id": pid, "user_id": uid}, {"$set": {"is_deleted": True}})
    await db.chunks.delete_many({"project_id": pid, "user_id": uid})
    return {"ok": True}


# ---------------- Submissions tracker ----------------
@api.get("/submissions")
async def list_submissions(project_id: Optional[str] = None, user: dict = Depends(require_user)):
    q = {"user_id": user["user_id"], **({"project_id": project_id} if project_id else {})}
    return await db.submissions.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)


async def _own_project(pid: str, uid: str):
    if not await db.projects.find_one({"id": pid, "user_id": uid}):
        raise HTTPException(404, "Project not found")


@api.post("/submissions")
async def create_submission(body: SubmissionIn, user: dict = Depends(require_user)):
    await _own_project(body.project_id, user["user_id"])
    doc = {**body.model_dump(), "id": new_id(), "user_id": user["user_id"], "created_at": now(),
           "history": [{"stage": body.stage, "at": now()}]}
    await db.submissions.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/submissions/{sid}")
async def update_submission(sid: str, body: SubmissionIn, user: dict = Depends(require_user)):
    cur = await db.submissions.find_one({"id": sid, "user_id": user["user_id"]}, {"_id": 0})
    if not cur:
        raise HTTPException(404, "Not found")
    await _own_project(body.project_id, user["user_id"])
    update = {"$set": body.model_dump()}
    if body.stage != cur.get("stage"):
        update["$push"] = {"history": {"stage": body.stage, "at": now()}}
    await db.submissions.update_one({"id": sid}, update)
    return await db.submissions.find_one({"id": sid}, {"_id": 0})


@api.delete("/submissions/{sid}")
async def delete_submission(sid: str, user: dict = Depends(require_user)):
    if (await db.submissions.delete_one({"id": sid, "user_id": user["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


# ---------------- Documents & RAG ----------------
ALLOWED = {"pdf": "application/pdf", "txt": "text/plain", "md": "text/markdown",
           "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


@api.post("/documents")
async def upload_document(file: UploadFile = File(...), project_id: str = Form(""), category: str = Form("Dossier"),
                          user: dict = Depends(require_user)):
    uid = user["user_id"]
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED:
        raise HTTPException(400, "Only PDF, DOCX, TXT or MD files are supported")
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 25MB)")
    if project_id:
        await _own_project(project_id, uid)
    text = await run_in_threadpool(rag.extract_text, data, ext)
    chunks = rag.chunk_text(text)
    if not chunks:
        raise HTTPException(400, "No readable text found in this file")
    stored = await run_in_threadpool(put_object, f"{APP_NAME}/uploads/{uid}/{new_id()}.{ext}", data, ALLOWED[ext])
    doc_id = new_id()
    doc = {"id": doc_id, "user_id": uid, "project_id": project_id or None, "category": category,
           "filename": file.filename, "storage_path": stored["path"], "content_type": ALLOWED[ext],
           "size": len(data), "chunk_count": len(chunks), "chars": len(text), "is_deleted": False, "created_at": now()}
    await db.documents.insert_one(doc)
    await db.chunks.insert_many([{"id": new_id(), "user_id": uid, "doc_id": doc_id, "project_id": project_id or None,
                                  "filename": file.filename, "idx": i, "text": c} for i, c in enumerate(chunks)])
    doc.pop("_id", None)
    return doc


@api.get("/documents")
async def list_documents(user: dict = Depends(require_user)):
    return await db.documents.find({"user_id": user["user_id"], "is_deleted": False}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.delete("/documents/{did}")
async def delete_document(did: str, user: dict = Depends(require_user)):
    res = await db.documents.update_one({"id": did, "user_id": user["user_id"]}, {"$set": {"is_deleted": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    await db.chunks.delete_many({"doc_id": did, "user_id": user["user_id"]})
    return {"ok": True}


@api.get("/documents/{did}/download")
async def download_document(did: str, user: dict = Depends(require_user)):
    doc = await db.documents.find_one({"id": did, "user_id": user["user_id"], "is_deleted": False})
    if not doc:
        raise HTTPException(404, "Not found")
    data, _ = await run_in_threadpool(get_object, doc["storage_path"])
    return Response(content=data, media_type=doc["content_type"],
                    headers={"Content-Disposition": f'attachment; filename="{doc["filename"]}"'})


async def retrieve(uid: str, query: str, project_id: Optional[str], k: int = 6) -> list[dict]:
    q = {"user_id": uid}
    if project_id:
        q["project_id"] = {"$in": [project_id, None]}
    chunks = await db.chunks.find(q, {"_id": 0, "user_id": 0}).to_list(8000)
    hits = await run_in_threadpool(rag.rank, query, chunks, k)
    return [{"ref": f"S{i + 1}", "filename": h["filename"], "doc_id": h["doc_id"], "idx": h["idx"],
             "score": h["score"], "text": h["text"]} for i, h in enumerate(hits)]


@api.post("/rag/search")
async def rag_search(body: SearchIn, user: dict = Depends(require_user)):
    return await retrieve(user["user_id"], body.query, body.project_id, min(body.k, 15))


# ---------------- Learning memory ----------------
async def learning_context(uid: str, agent_id: str, query: str) -> tuple[str, list[str]]:
    guidance = await db.learnings.find({"user_id": uid, "agent_id": agent_id, "type": "guidance"}, {"_id": 0}) \
        .sort("created_at", -1).limit(15).to_list(15)
    exemplars = await db.learnings.find({"user_id": uid, "agent_id": agent_id, "type": "exemplar"}, {"_id": 0}) \
        .sort("created_at", -1).limit(60).to_list(60)
    ranked = await run_in_threadpool(rag.rank, query, [{**e, "text": e["prompt"] + " " + e["content"]} for e in exemplars], 2)
    parts, used = [], [g["id"] for g in guidance] + [e["id"] for e in ranked]
    if guidance:
        parts.append("LEARNED GUIDANCE (from user feedback):\n" + "\n".join(f"- {g['text']}" for g in guidance))
    if ranked:
        parts.append("APPROVED PAST OUTPUTS (match this quality/style):\n" + "\n\n".join(
            f"### Request: {e['prompt'][:300]}\n{e['content'][:1800]}" for e in ranked))
    if used:
        await db.learnings.update_many({"id": {"$in": used}}, {"$inc": {"applied_count": 1}})
    return "\n\n".join(parts), used


@api.get("/learning")
async def list_learning(agent_id: Optional[str] = None, user: dict = Depends(require_user)):
    q = {"user_id": user["user_id"], **({"agent_id": agent_id} if agent_id else {})}
    return await db.learnings.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.post("/learning")
async def add_guidance(body: GuidanceIn, user: dict = Depends(require_user)):
    if body.agent_id not in AGENTS or not body.text.strip():
        raise HTTPException(400, "Invalid guidance")
    doc = {"id": new_id(), "user_id": user["user_id"], "agent_id": body.agent_id, "type": "guidance",
           "text": body.text.strip(), "source": "manual", "applied_count": 0, "created_at": now()}
    await db.learnings.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.delete("/learning/{lid}")
async def delete_learning(lid: str, user: dict = Depends(require_user)):
    if (await db.learnings.delete_one({"id": lid, "user_id": user["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@api.post("/messages/{mid}/feedback")
async def feedback(mid: str, body: FeedbackIn, user: dict = Depends(require_user)):
    uid = user["user_id"]
    msg = await db.messages.find_one({"id": mid, "user_id": uid, "role": "assistant"}, {"_id": 0})
    if not msg:
        raise HTTPException(404, "Not found")
    fb = {"rating": body.rating, "status": body.status, "comment": body.comment, "at": now()}
    await db.messages.update_one({"id": mid}, {"$set": {"feedback": fb}})
    base = {"user_id": uid, "agent_id": msg["agent_id"], "message_id": mid, "applied_count": 0, "created_at": now()}
    created = []
    if body.status == "approved" or (body.rating or 0) >= 4:
        await db.learnings.delete_many({"message_id": mid, "type": "exemplar", "user_id": uid})
        created.append({**base, "id": new_id(), "type": "exemplar", "prompt": msg.get("prompt", ""),
                        "content": msg["content"], "rating": body.rating, "source": "approved output"})
    if body.comment.strip() and not await db.learnings.find_one(
            {"user_id": uid, "agent_id": msg["agent_id"], "type": "guidance", "text": body.comment.strip()}):
        created.append({**base, "id": new_id(), "type": "guidance", "text": body.comment.strip(),
                        "source": "rejection" if body.status == "rejected" else "feedback"})
    if created:
        await db.learnings.insert_many(created)
    return {"ok": True, "learned": len(created), "feedback": fb}


# ---------------- Conversations ----------------
@api.get("/conversations")
async def list_conversations(agent_id: str, project_id: Optional[str] = None, user: dict = Depends(require_user)):
    q = {"user_id": user["user_id"], "agent_id": agent_id, **({"project_id": project_id} if project_id else {})}
    return await db.conversations.find(q, {"_id": 0}).sort("updated_at", -1).to_list(200)


@api.get("/conversations/{cid}/messages")
async def get_messages(cid: str, user: dict = Depends(require_user)):
    if not await db.conversations.find_one({"id": cid, "user_id": user["user_id"]}):
        raise HTTPException(404, "Not found")
    return await db.messages.find({"conversation_id": cid}, {"_id": 0}).sort("created_at", 1).to_list(500)


@api.delete("/conversations/{cid}")
async def delete_conversation(cid: str, user: dict = Depends(require_user)):
    if (await db.conversations.delete_one({"id": cid, "user_id": user["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    await db.messages.delete_many({"conversation_id": cid})
    return {"ok": True}


# ---------------- Agents ----------------
async def project_context(uid: str, pid: Optional[str]) -> str:
    if not pid:
        return "No project selected - answer generally and ask for missing product details where essential."
    p = await db.projects.find_one({"id": pid, "user_id": uid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Project not found")
    subs = await db.submissions.find({"project_id": pid, "user_id": uid}, {"_id": 0, "history": 0}).to_list(100)
    lines = [f"PROJECT: {p['name']}", f"Product type: {p['product_type']}", f"Product: {p['product_name']}",
             f"Active ingredient / device: {p['active_ingredient']}", f"Dosage form / device class: {p['dosage_form']}",
             f"Therapeutic area: {p['therapeutic_area']}", f"Target authorities: {', '.join(p['authorities']) or 'not set'}",
             f"Notes: {p['description']}"]
    if subs:
        lines.append("SUBMISSION TRACKER:")
        lines += [f"- {s['authority']} | {s['submission_type']} | pathway: {s['pathway'] or 'TBD'} | stage: {s['stage']} | "
                  f"ref: {s['reference_no'] or '-'} | submitted: {s['submission_date'] or '-'} | target: {s['target_date'] or '-'} | "
                  f"owner: {s['owner'] or '-'} | notes: {s['notes'][:200]}" for s in subs]
    return "\n".join(lines)


def make_chat(system: str, max_tokens: int = 8000) -> LlmChat:
    return LlmChat(api_key=LLM_KEY, session_id=new_id(), system_message=system) \
        .with_model(*MODEL).with_params(max_tokens=max_tokens)


async def stream_text(chat: LlmChat, text: str):
    async for ev in chat.stream_message(UserMessage(text=text)):
        if isinstance(ev, TextDelta):
            yield ev.content
        elif isinstance(ev, StreamDone):
            break


def system_for(agent_id: str, ctx: str, learned: str) -> str:
    return "\n\n".join(x for x in [BASE, AGENTS[agent_id]["prompt"], ctx, learned] if x)


def sources_block(sources: list[dict]) -> str:
    if not sources:
        return ""
    return "KNOWLEDGE-BASE EXCERPTS (vector retrieval):\n" + "\n\n".join(
        f"[{s['ref']}] ({s['filename']}, chunk {s['idx']}, score {s['score']}):\n{s['text']}" for s in sources)


async def run_specialist(uid, agent_id, task, ctx, src_text, queue, history=""):
    learned, used = await learning_context(uid, agent_id, task)
    chat = make_chat(system_for(agent_id, ctx, learned), 4000)
    out = []
    prompt = "\n\n".join(x for x in [history, src_text, f"TASK FROM ORCHESTRATOR:\n{task}\n\nBe focused and concise (max ~500 words)."] if x)
    async for d in stream_text(chat, prompt):
        out.append(d)
        await queue.put({"type": "agent_delta", "agent": agent_id, "content": d})
    await queue.put({"type": "agent_done", "agent": agent_id})
    return {"agent": agent_id, "task": task, "output": "".join(out), "learnings_applied": len(used)}


def parse_plan(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    try:
        plan = json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError:
        plan = {}
    assignments = [a for a in plan.get("assignments", []) if a.get("agent") in SPECIALISTS][:4]
    if not assignments:
        assignments = [{"agent": "strategy", "task": "Address the user's request from a regulatory strategy perspective."}]
    return {"reasoning": plan.get("reasoning", ""), "assignments": assignments}


async def orchestrate(uid, body, ctx, sources, history, queue):
    await queue.put({"type": "status", "text": "Orchestrator is planning the delegation..."})
    roster = "\n".join(f"- {k}: {AGENTS[k]['name']} - {AGENTS[k]['scope']}" for k in SPECIALISTS)
    learned, used = await learning_context(uid, "orchestrator", body.message)
    planner = make_chat(system_for("orchestrator", ctx, learned), 1500)
    plan_text = "".join([d async for d in stream_text(planner, (
        f"{history}\n\nUSER REQUEST:\n{body.message}\n\nSPECIALIST AGENTS:\n{roster}\n\n"
        "Choose the 1-4 most relevant specialists and give each a precise sub-task. Reply ONLY with JSON: "
        '{"reasoning": "one sentence", "assignments": [{"agent": "<id>", "task": "<sub-task>"}]}'))])
    plan = parse_plan(plan_text)
    await queue.put({"type": "plan", "plan": plan})
    src_text = sources_block(sources)
    results = await asyncio.gather(*[run_specialist(uid, a["agent"], a["task"], ctx, src_text, queue, history)
                                     for a in plan["assignments"]])
    await queue.put({"type": "status", "text": "Orchestrator is synthesising the final deliverable..."})
    synth = make_chat(system_for("orchestrator", ctx, learned), 8000)
    reports = "\n\n".join(f"## Report from {AGENTS[r['agent']]['name']}\nTask: {r['task']}\n\n{r['output']}" for r in results)
    out = []
    async for d in stream_text(synth, f"{history}\n\n{src_text}\n\nUSER REQUEST:\n{body.message}\n\nSPECIALIST REPORTS:\n{reports}\n\n"
                                      "Synthesise a single integrated deliverable for the user."):
        out.append(d)
        await queue.put({"type": "delta", "content": d})
    return "".join(out), plan, results, len(used) + sum(r["learnings_applied"] for r in results)


async def single_agent(uid, agent_id, body, ctx, sources, history, queue):
    learned, used = await learning_context(uid, agent_id, body.message)
    chat = make_chat(system_for(agent_id, ctx, learned))
    out = []
    prompt = "\n\n".join(x for x in [history, sources_block(sources), f"USER REQUEST:\n{body.message}"] if x)
    async for d in stream_text(chat, prompt):
        out.append(d)
        await queue.put({"type": "delta", "content": d})
    return "".join(out), None, [], len(used)


@api.post("/agents/{agent_id}/chat")
async def agent_chat(agent_id: str, body: ChatIn, user: dict = Depends(require_user)):
    if agent_id not in AGENTS:
        raise HTTPException(404, "Unknown agent")
    if not body.message.strip():
        raise HTTPException(400, "Message is empty")
    uid = user["user_id"]
    ctx = await project_context(uid, body.project_id)
    cid = body.conversation_id
    if cid:
        if not await db.conversations.find_one({"id": cid, "user_id": uid, "agent_id": agent_id}):
            raise HTTPException(404, "Conversation not found")
    else:
        cid = new_id()
        await db.conversations.insert_one({"id": cid, "user_id": uid, "agent_id": agent_id, "project_id": body.project_id,
                                           "title": body.message.strip()[:70], "created_at": now(), "updated_at": now()})
    prior = await db.messages.find({"conversation_id": cid}, {"_id": 0}).sort("created_at", -1).limit(8).to_list(8)
    history = ""
    if prior:
        history = "CONVERSATION SO FAR:\n" + "\n\n".join(f"{m['role'].upper()}: {m['content'][:1500]}" for m in reversed(prior))
    use_rag = body.use_rag or agent_id == "rag_review"
    sources = await retrieve(uid, body.message, body.project_id, 8 if agent_id == "rag_review" else 5) if use_rag else []
    await db.messages.insert_one({"id": new_id(), "conversation_id": cid, "user_id": uid, "agent_id": agent_id,
                                  "role": "user", "content": body.message, "created_at": now()})

    queue: asyncio.Queue = asyncio.Queue()
    runner = orchestrate if agent_id == "orchestrator" else (lambda *a: single_agent(a[0], agent_id, *a[1:]))

    async def work():
        try:
            content, plan, results, applied = await runner(uid, body, ctx, sources, history, queue)
            mid = new_id()
            await db.messages.insert_one({
                "id": mid, "conversation_id": cid, "user_id": uid, "agent_id": agent_id, "role": "assistant",
                "content": content, "prompt": body.message, "plan": plan, "delegations": results,
                "sources": [{k: s[k] for k in ("ref", "filename", "score", "idx")} | {"text": s["text"][:400]} for s in sources],
                "learnings_applied": applied, "project_id": body.project_id,
                "conversation_title": body.message.strip()[:70], "created_at": now()})
            await db.conversations.update_one({"id": cid}, {"$set": {"updated_at": now()}})
            await queue.put({"type": "done", "message_id": mid, "conversation_id": cid, "learnings_applied": applied})
        except Exception as exc:
            logger.exception("agent run failed")
            await queue.put({"type": "error", "text": f"Agent error: {exc}"})
        finally:
            await queue.put(None)

    async def events():
        yield f"data: {json.dumps({'type': 'start', 'conversation_id': cid, 'sources': [{k: s[k] for k in ('ref', 'filename', 'score', 'idx')} for s in sources]})}\n\n"
        task = asyncio.create_task(work())
        try:
            while True:
                try:
                    ev = await asyncio.wait_for(queue.get(), timeout=10)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
                    continue
                if ev is None:
                    break
                yield f"data: {json.dumps(ev)}\n\n"
        finally:
            if not task.done():
                await task

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


app.include_router(api)
app.include_router(clerk_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await run_in_threadpool(init_storage)
        logger.info("Storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()

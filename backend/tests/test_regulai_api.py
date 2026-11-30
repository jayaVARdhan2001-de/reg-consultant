# RegulAI backend regression tests: auth, projects, submissions, documents/RAG, agents SSE, learning, dashboard
import io
import json
import os
import subprocess
import time

import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def _token(email):
    return subprocess.check_output(["python", "/app/scripts/clerk_test_token.py", email], cwd="/app/backend").decode().strip()


@pytest.fixture(scope="module")
def tok_a():
    return _token("ra.tester+clerk_test@example.com")


@pytest.fixture(scope="module")
def tok_b():
    return _token("ra.tester2+clerk_test@example.com")


def H(t):
    return {"Authorization": f"Bearer {t}"}


def sse(token, agent, payload, timeout=240):
    r = requests.post(f"{API}/agents/{agent}/chat", json=payload, headers=H(token), stream=True, timeout=timeout)
    assert r.status_code == 200, r.text
    evs = []
    for line in r.iter_lines(decode_unicode=True):
        if line and line.startswith("data: "):
            evs.append(json.loads(line[6:]))
    return evs


# --- Auth ---
class TestAuth:
    @pytest.mark.parametrize("method,path", [("get", "/dashboard"), ("get", "/projects"), ("get", "/submissions"),
                                             ("get", "/documents"), ("get", "/learning"), ("post", "/rag/search"),
                                             ("get", "/conversations?agent_id=query"), ("post", "/agents/query/chat")])
    def test_noauth_401(self, method, path):
        r = getattr(requests, method)(f"{API}{path}", json={"query": "x", "message": "x"})
        assert r.status_code == 401

    def test_bad_token_401(self):
        assert requests.get(f"{API}/projects", headers=H("garbage.token.x")).status_code == 401

    def test_public_meta(self):
        r = requests.get(f"{API}/meta")
        assert r.status_code == 200
        d = r.json()
        assert len(d["agents"]) == 8 and any(a["code"] == "CDSCO" for a in d["authorities"])
        assert requests.get(f"{API}/clerk/config").json()["enabled"] is True


# --- Projects, submissions, isolation ---
class TestProjectsSubmissions:
    def test_full_flow(self, tok_a, tok_b):
        p = requests.post(f"{API}/projects", headers=H(tok_a), json={"name": "TEST_Proj", "authorities": ["FDA", "SFDA"],
                                                                       "product_type": "Medical device"}).json()
        pid = p["id"]
        try:
            assert p["authorities"] == ["FDA", "SFDA"] and "_id" not in p
            assert any(x["id"] == pid for x in requests.get(f"{API}/projects", headers=H(tok_a)).json())
            # isolation
            assert not any(x["id"] == pid for x in requests.get(f"{API}/projects", headers=H(tok_b)).json())
            assert requests.put(f"{API}/projects/{pid}", headers=H(tok_b), json={"name": "hack"}).status_code == 404
            assert requests.delete(f"{API}/projects/{pid}", headers=H(tok_b)).status_code == 404
            assert requests.post(f"{API}/submissions", headers=H(tok_b), json={"project_id": pid, "authority": "FDA"}).status_code == 404
            # update
            u = requests.put(f"{API}/projects/{pid}", headers=H(tok_a), json={"name": "TEST_Proj2", "authorities": ["EMA"]})
            assert u.status_code == 200 and u.json()["name"] == "TEST_Proj2"
            # submissions
            s = requests.post(f"{API}/submissions", headers=H(tok_a), json={"project_id": pid, "authority": "FDA", "target_date": "2027-01-01"}).json()
            assert s["history"][0]["stage"] == "Planning"
            s2 = requests.put(f"{API}/submissions/{s['id']}", headers=H(tok_a), json={**{k: s[k] for k in ("project_id", "authority")}, "stage": "Submitted"}).json()
            assert s2["stage"] == "Submitted" and len(s2["history"]) == 2
            s3 = requests.put(f"{API}/submissions/{s['id']}", headers=H(tok_a), json={"project_id": pid, "authority": "FDA", "stage": "Submitted"}).json()
            assert len(s3["history"]) == 2
            assert requests.put(f"{API}/submissions/{s['id']}", headers=H(tok_b), json={"project_id": pid, "authority": "FDA"}).status_code == 404
            lst = requests.get(f"{API}/submissions?project_id={pid}", headers=H(tok_a)).json()
            assert len(lst) == 1
            assert requests.get(f"{API}/submissions?project_id={pid}", headers=H(tok_b)).json() == []
            d = requests.get(f"{API}/dashboard", headers=H(tok_a)).json()
            assert d["by_stage"]["Submitted"] >= 1 and d["projects"] >= 1 and "agent_stats" in d
            assert requests.post(f"{API}/submissions", headers=H(tok_a), json={"project_id": "nope", "authority": "FDA"}).status_code == 404
            assert requests.delete(f"{API}/submissions/{s['id']}", headers=H(tok_a)).status_code == 200
            assert requests.get(f"{API}/submissions?project_id={pid}", headers=H(tok_a)).json() == []
        finally:
            requests.delete(f"{API}/projects/{pid}", headers=H(tok_a))
        assert requests.put(f"{API}/projects/{pid}", headers=H(tok_a), json={"name": "x"}).status_code == 404


# --- Documents & RAG ---
class TestDocuments:
    def test_txt_docx_pdf_and_search(self, tok_a, tok_b):
        from docx import Document
        ids = []
        try:
            txt = ("Stability data for TEST_Zentrafil tablets 24 months long-term at 25C/60%RH. " * 40).encode()
            r = requests.post(f"{API}/documents", headers=H(tok_a), files={"file": ("TEST_stab.txt", txt, "text/plain")}, data={"category": "Dossier"})
            assert r.status_code == 200, r.text
            ids.append(r.json()["id"]); assert r.json()["chunk_count"] >= 2
            buf = io.BytesIO(); dd = Document(); dd.add_paragraph("TEST_ docx bioequivalence study crossover design healthy volunteers"); dd.save(buf)
            r = requests.post(f"{API}/documents", headers=H(tok_a), files={"file": ("TEST_be.docx", buf.getvalue())})
            assert r.status_code == 200, r.text; ids.append(r.json()["id"])
            # pdf: build minimal with reportlab if present else pypdf blank -> expect 400 no text
            try:
                from reportlab.pdfgen import canvas
                pb = io.BytesIO(); c = canvas.Canvas(pb); c.drawString(50, 750, "TEST_ pdf impurity profile nitrosamine risk assessment"); c.save()
                r = requests.post(f"{API}/documents", headers=H(tok_a), files={"file": ("TEST_imp.pdf", pb.getvalue())})
                assert r.status_code == 200, r.text; ids.append(r.json()["id"])
            except ImportError:
                print("reportlab not installed; PDF upload skipped")
            assert requests.post(f"{API}/documents", headers=H(tok_a), files={"file": ("x.exe", b"abc")}).status_code == 400
            assert requests.post(f"{API}/documents", headers=H(tok_a), files={"file": ("e.txt", b"   ")}).status_code == 400
            lst = requests.get(f"{API}/documents", headers=H(tok_a)).json()
            assert {i for i in ids} <= {d["id"] for d in lst}
            dl = requests.get(f"{API}/documents/{ids[0]}/download", headers=H(tok_a))
            assert dl.status_code == 200 and dl.content == txt
            assert requests.get(f"{API}/documents/{ids[0]}/download", headers=H(tok_b)).status_code == 404
            hits = requests.post(f"{API}/rag/search", headers=H(tok_a), json={"query": "stability long-term Zentrafil"}).json()
            assert hits and hits[0]["filename"] == "TEST_stab.txt" and hits[0]["score"] > 0
            assert all(hits[i]["score"] >= hits[i + 1]["score"] for i in range(len(hits) - 1))
            hb = requests.post(f"{API}/rag/search", headers=H(tok_b), json={"query": "stability long-term Zentrafil"}).json()
            assert not any(h["doc_id"] in ids for h in hb)
            assert requests.delete(f"{API}/documents/{ids[0]}", headers=H(tok_b)).status_code == 404
            assert requests.delete(f"{API}/documents/{ids[0]}", headers=H(tok_a)).status_code == 200
            hits = requests.post(f"{API}/rag/search", headers=H(tok_a), json={"query": "stability long-term Zentrafil"}).json()
            assert not any(h["doc_id"] == ids[0] for h in hits)
            assert ids[0] not in {d["id"] for d in requests.get(f"{API}/documents", headers=H(tok_a)).json()}
        finally:
            for i in ids:
                requests.delete(f"{API}/documents/{i}", headers=H(tok_a))

    def test_stopword_only_query(self, tok_a):
        # Query made only of English stop words -> TF-IDF empty vocabulary edge case
        r = requests.post(f"{API}/rag/search", headers=H(tok_a), json={"query": "the and of"})
        assert r.status_code == 200, f"{r.status_code} {r.text[:200]}"


# --- Learning manual rules ---
class TestLearningManual:
    def test_manual_rule(self, tok_a, tok_b):
        r = requests.post(f"{API}/learning", headers=H(tok_a), json={"agent_id": "comms", "text": "TEST_ always add RACI"})
        assert r.status_code == 200; lid = r.json()["id"]
        assert any(x["id"] == lid for x in requests.get(f"{API}/learning?agent_id=comms", headers=H(tok_a)).json())
        assert requests.post(f"{API}/learning", headers=H(tok_a), json={"agent_id": "bad", "text": "x"}).status_code == 400
        assert requests.post(f"{API}/learning", headers=H(tok_a), json={"agent_id": "comms", "text": "  "}).status_code == 400
        assert requests.delete(f"{API}/learning/{lid}", headers=H(tok_b)).status_code == 404
        assert requests.delete(f"{API}/learning/{lid}", headers=H(tok_a)).status_code == 200
        assert not any(x["id"] == lid for x in requests.get(f"{API}/learning", headers=H(tok_a)).json())


# --- Agent chat (LLM) + feedback self-learning ---
class TestAgentsLLM:
    def test_specialist_feedback_learning(self, tok_a, tok_b):
        assert requests.post(f"{API}/agents/nope/chat", headers=H(tok_a), json={"message": "x"}).status_code == 404
        assert requests.post(f"{API}/agents/query/chat", headers=H(tok_a), json={"message": "  "}).status_code == 400
        t0 = time.time()
        evs = sse(tok_a, "labelling", {"message": "TEST_ List 3 mandatory SFDA PIL headings. Under 60 words.", "use_rag": False})
        print("labelling run", round(time.time() - t0), "s", [e["type"] for e in evs][:3], evs[-1])
        types = [e["type"] for e in evs]
        assert types[0] == "start" and "delta" in types and types[-1] == "done", evs[-1]
        done = evs[-1]; cid, mid = done["conversation_id"], done["message_id"]
        try:
            msgs = requests.get(f"{API}/conversations/{cid}/messages", headers=H(tok_a)).json()
            assert [m["role"] for m in msgs] == ["user", "assistant"] and len(msgs[1]["content"]) > 20
            assert requests.get(f"{API}/conversations/{cid}/messages", headers=H(tok_b)).status_code == 404
            assert any(c["id"] == cid for c in requests.get(f"{API}/conversations?agent_id=labelling", headers=H(tok_a)).json())
            assert requests.post(f"{API}/messages/{mid}/feedback", headers=H(tok_b), json={"status": "approved"}).status_code == 404
            fb = requests.post(f"{API}/messages/{mid}/feedback", headers=H(tok_a),
                               json={"status": "approved", "rating": 5, "comment": "TEST_ Always include Arabic heading equivalents"}).json()
            assert fb["learned"] == 2
            ls = requests.get(f"{API}/learning?agent_id=labelling", headers=H(tok_a)).json()
            mine = [l for l in ls if l.get("message_id") == mid]
            assert {l["type"] for l in mine} == {"exemplar", "guidance"}
            evs2 = sse(tok_a, "labelling", {"message": "TEST_ SFDA PIL headings again, under 40 words.", "conversation_id": cid, "use_rag": False})
            assert evs2[-1]["type"] == "done" and evs2[-1]["learnings_applied"] > 0, evs2[-1]
            msgs = requests.get(f"{API}/conversations/{cid}/messages", headers=H(tok_a)).json()
            assert len(msgs) == 4
        finally:
            for l in requests.get(f"{API}/learning?agent_id=labelling", headers=H(tok_a)).json():
                if l.get("message_id") == mid:
                    requests.delete(f"{API}/learning/{l['id']}", headers=H(tok_a))
            assert requests.delete(f"{API}/conversations/{cid}", headers=H(tok_a)).status_code == 200
        assert requests.get(f"{API}/conversations/{cid}/messages", headers=H(tok_a)).status_code == 404

    def test_orchestrator(self, tok_a):
        t0 = time.time()
        evs = sse(tok_a, "orchestrator", {"message": "TEST_ Quick filing plan for a generic tablet in SFDA. Under 80 words.", "use_rag": False}, timeout=300)
        types = [e["type"] for e in evs]
        print("orchestrator", round(time.time() - t0), "s", sorted(set(types)))
        try:
            assert types[0] == "start" and types[-1] == "done", evs[-1]
            plan = next(e for e in evs if e["type"] == "plan")["plan"]
            assert 1 <= len(plan["assignments"]) <= 4
            for t in ("status", "agent_delta", "agent_done", "delta"):
                assert t in types
            done_agents = {e["agent"] for e in evs if e["type"] == "agent_done"}
            assert done_agents == {a["agent"] for a in plan["assignments"]}
            msgs = requests.get(f"{API}/conversations/{evs[-1]['conversation_id']}/messages", headers=H(tok_a)).json()
            assert msgs[-1]["delegations"] and msgs[-1]["plan"]
        finally:
            requests.delete(f"{API}/conversations/{evs[0]['conversation_id']}", headers=H(tok_a))

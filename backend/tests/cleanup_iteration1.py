# One-off cleanup of records created by testing iteration_1 UI run (by id only)
import os
import subprocess

import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
t = subprocess.check_output(["python", "/app/scripts/clerk_test_token.py", "ra.tester+clerk_test@example.com"], cwd="/app/backend").decode().strip()
h = {"Authorization": "Bearer " + t}
pids = {p["id"] for p in requests.get(f"{API}/projects", headers=h).json()}
for s in requests.get(f"{API}/submissions", headers=h).json():
    if s["project_id"] not in pids:
        print("orphan sub", s["id"], requests.delete(f"{API}/submissions/{s['id']}", headers=h).status_code)
print("ui project", requests.delete(f"{API}/projects/25e601d8-7c3d-406d-b65f-707b7b149059", headers=h).status_code)
for d in requests.get(f"{API}/documents", headers=h).json():
    if d["filename"] == "TEST_ui_psmf.txt":
        print("doc", requests.delete(f"{API}/documents/{d['id']}", headers=h).status_code)
for c in requests.get(f"{API}/conversations?agent_id=comms", headers=h).json():
    if c["title"].startswith("TEST_ Write a 2-sentence email"):
        mids = {m["id"] for m in requests.get(f"{API}/conversations/{c['id']}/messages", headers=h).json()}
        for l in requests.get(f"{API}/learning?agent_id=comms", headers=h).json():
            if l.get("message_id") in mids:
                print("learning", requests.delete(f"{API}/learning/{l['id']}", headers=h).status_code)
        print("conv", requests.delete(f"{API}/conversations/{c['id']}", headers=h).status_code)
print(requests.get(f"{API}/dashboard", headers=h).json() | {"agent_stats": "...", "recent": "...", "upcoming": "..."})

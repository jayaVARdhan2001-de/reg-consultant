# PDF upload + submission project_id re-validation on PUT (IDOR) checks
import os
import subprocess

import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"


def tok(e):
    return subprocess.check_output(["python", "/app/scripts/clerk_test_token.py", e], cwd="/app/backend").decode().strip()


def _pdf(text):
    stream = f"BT /F1 12 Tf 50 750 Td ({text}) Tj ET".encode()
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offs = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offs.append(len(out)); out += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    x = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offs)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % (len(objs) + 1, x)
    return out


def test_pdf_upload():
    h = {"Authorization": "Bearer " + tok("ra.tester+clerk_test@example.com")}
    r = requests.post(f"{API}/documents", headers=h, files={"file": ("TEST_nitro.pdf", _pdf("TEST nitrosamine risk assessment report"))})
    assert r.status_code == 200, r.text
    did = r.json()["id"]
    try:
        assert r.json()["chunk_count"] == 1
        hits = requests.post(f"{API}/rag/search", headers=h, json={"query": "nitrosamine risk"}).json()
        assert hits and hits[0]["doc_id"] == did
    finally:
        requests.delete(f"{API}/documents/{did}", headers=h)


def test_submission_put_revalidates_project():
    ha = {"Authorization": "Bearer " + tok("ra.tester+clerk_test@example.com")}
    hb = {"Authorization": "Bearer " + tok("ra.tester2+clerk_test@example.com")}
    pa = requests.post(f"{API}/projects", headers=ha, json={"name": "TEST_A"}).json()["id"]
    pb = requests.post(f"{API}/projects", headers=hb, json={"name": "TEST_B"}).json()["id"]
    try:
        s = requests.post(f"{API}/submissions", headers=ha, json={"project_id": pa, "authority": "FDA"}).json()
        r = requests.put(f"{API}/submissions/{s['id']}", headers=ha, json={"project_id": pb, "authority": "FDA"})
        assert r.status_code == 404, f"PUT accepted foreign/unknown project_id: {r.status_code} -> {r.json().get('project_id')}"
    finally:
        requests.delete(f"{API}/projects/{pa}", headers=ha)
        requests.delete(f"{API}/projects/{pb}", headers=hb)

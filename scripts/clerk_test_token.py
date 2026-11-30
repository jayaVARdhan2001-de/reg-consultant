import urllib.parse
import os, json, urllib.request
from dotenv import load_dotenv; load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
def bapi(path, body, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
        headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))
import sys
email = sys.argv[1] if len(sys.argv) > 1 else "ra.tester+clerk_test@example.com"
users = bapi(f"/users?email_address={urllib.parse.quote(email)}", None, "GET") if False else None
try:
    user = bapi("/users", {"email_address": [email]})
except Exception:
    req = urllib.request.Request("https://api.clerk.com/v1/users?email_address=" + urllib.parse.quote(email), headers={"Authorization": "Bearer " + SK, "User-Agent": "emergent-test"})
    user = json.load(urllib.request.urlopen(req))[0]
session = bapi("/sessions", {"user_id": user["id"]})
print(bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 3600})["jwt"])

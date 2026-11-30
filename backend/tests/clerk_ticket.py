# Helper: create a Clerk sign-in ticket for UI tests (usage: python clerk_ticket.py [email])
import json
import os
import sys
import urllib.parse
import urllib.request

from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
H = {"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"}
email = sys.argv[1] if len(sys.argv) > 1 else "ra.tester+clerk_test@example.com"
u = json.load(urllib.request.urlopen(urllib.request.Request(
    "https://api.clerk.com/v1/users?email_address=" + urllib.parse.quote(email), headers=H)))[0]
t = json.load(urllib.request.urlopen(urllib.request.Request(
    "https://api.clerk.com/v1/sign_in_tokens", data=json.dumps({"user_id": u["id"]}).encode(), headers=H, method="POST")))
print(t["token"])

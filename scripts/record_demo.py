import asyncio
import json
import os
import urllib.parse
import urllib.request

from dotenv import load_dotenv
from playwright.async_api import async_playwright

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
BASE = os.environ["REACT_APP_BACKEND_URL"]
EMAIL = "ra.tester+clerk_test@example.com"


def clerk(path, body=None, method="GET"):
    req = urllib.request.Request(
        "https://api.clerk.com/v1" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "demo"})
    return json.load(urllib.request.urlopen(req))


async def pause(page, ms=2500):
    await page.wait_for_timeout(ms)


async def main():
    user = clerk("/users?email_address=" + urllib.parse.quote(EMAIL))[0]
    ticket = clerk("/sign_in_tokens", {"user_id": user["id"], "expires_in_seconds": 3600}, "POST")["token"]
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900},
                                        record_video_dir="/tmp/demo_video", record_video_size={"width": 1440, "height": 900})
        page = await ctx.new_page()
        await page.goto(BASE + "/sign-in")
        await pause(page, 5000)
        await page.evaluate("""async (t) => { const si = await window.Clerk.client.signIn.create({strategy:'ticket', ticket:t});
            await window.Clerk.setActive({session: si.createdSessionId}); }""", ticket)
        await page.goto(BASE + "/")
        await pause(page, 5000)
        await page.mouse.wheel(0, 500)
        await pause(page)
        await page.mouse.wheel(0, -500)

        sel = page.locator("[data-testid='header-project-select']")
        if await sel.count():
            await sel.click()
            await pause(page, 800)
            opt = page.get_by_role("option").nth(1)
            if await opt.count():
                await opt.click()
        await pause(page, 1500)

        for nav in ["projects", "tracker", "knowledge", "agents"]:
            await page.click(f"[data-testid='nav-{nav}']")
            await pause(page, 3500)
            if nav == "tracker":
                kb = page.locator("[data-testid='view-kanban-btn']")
                if await kb.count():
                    await kb.click()
                    await pause(page, 3000)
            if nav == "knowledge":
                await page.fill("[data-testid='rag-search-input']", "shelf life storage conditions")
                await page.click("[data-testid='rag-search-btn']")
                await pause(page, 3500)

        await page.goto(BASE + "/agents/labelling")
        await pause(page, 3000)
        await page.fill("[data-testid='agent-chat-input']",
                        "Draft a short SFDA-compliant PIL section 'How to store Glucofine XR' in English and Arabic (under 120 words).")
        await pause(page, 1200)
        await page.click("[data-testid='agent-chat-send-btn']")
        await pause(page, 35000)
        await page.mouse.wheel(0, 2000)
        await pause(page, 3000)
        approve = page.locator("[data-testid='approve-output-btn']").last
        if await approve.count():
            await approve.click()
            await pause(page, 1000)
            box = page.locator("[data-testid='feedback-comment-input']")
            if await box.count():
                await box.fill("Good - always include Arabic translation for SFDA")
                await page.click("[data-testid='feedback-submit-btn']")
                await pause(page, 3000)

        await page.goto(BASE + "/agents/orchestrator")
        await pause(page, 3000)
        await page.fill("[data-testid='agent-chat-input']",
                        "Briefly (under 150 words) give the regulatory plan to launch Glucofine XR in Saudi Arabia and UAE.")
        await pause(page, 1200)
        await page.click("[data-testid='agent-chat-send-btn']")
        for _ in range(10):
            await pause(page, 8000)
            await page.mouse.wheel(0, 1500)
        await pause(page, 3000)

        await page.click("[data-testid='nav-learning']")
        await pause(page, 5000)
        await page.click("[data-testid='nav-dashboard']")
        await pause(page, 4000)
        await ctx.close()
        await browser.close()


asyncio.run(main())

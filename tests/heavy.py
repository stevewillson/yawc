"""Run python3 tests/heavy.py from the repo root with Playwright and Chromium."""
import shutil
import threading
from http.server import ThreadingHTTPServer
from browser import StaticHandler, sync_playwright

with ThreadingHTTPServer(("127.0.0.1", 0), StaticHandler) as http, sync_playwright() as pw:
    threading.Thread(target=http.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page()
    page.goto(f"http://127.0.0.1:{http.server_port}/Game.js")
    print(page.evaluate("import('/tests/heavy.js').then(m => m.run())"))
    browser.close()
    http.shutdown()

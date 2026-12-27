"""Phase 10 browser checks. Run from the repository root."""
import os
import shutil
import subprocess
import threading
from contextlib import contextmanager
from http.server import ThreadingHTTPServer

from browser import StaticHandler, sync_playwright


@contextmanager
def server(port):
    script = f'import {{Server}} from "./server/Server.ts"; new Server().listen({port}, "127.0.0.1");'
    process = subprocess.Popen([os.environ.get("DENO", "deno"), "eval", script],
                               stdout=subprocess.PIPE, text=True)
    try:
        yield int(process.stdout.readline().rsplit(":", 1)[-1])
    finally:
        process.terminate()
        process.wait(timeout=5)


def exercise(browser, url):
    errors = []
    pages = [browser.new_page(viewport={"width": 1280, "height": 720}) for _ in range(3)]
    a, b, c = pages
    for page in pages:
        page.set_default_timeout(12000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("""window.starts = 0""")
    c.route("**/images/*powerups-ex.png", lambda route: route.abort())
    # Hold the decode promise after download to exercise a slow first paint.
    b.add_init_script("""const decode = Image.prototype.decode;
      const gate = new Promise(resolve => window.releaseSheets = resolve);
      Image.prototype.decode = async function() { await gate; return decode.call(this); };""")
    for page in pages:
        page.goto(url, wait_until="commit")
    b.wait_for_selector("#connection")
    b.wait_for_function("document.readyState !== 'loading' && typeof releaseSheets === 'function'")
    assert b.locator("#submit").count() == 0
    b.evaluate("releaseSheets()")
    c.get_by_text("Powerup artwork unavailable", exact=False).wait_for()
    assert c.evaluate("""async () => {
      const {WHUtil} = await import('/WHUtil.js');
      return [WHUtil.smallPowerups, WHUtil.powerups].every(canvas => {
        const pixels = canvas.getContext("2d").getImageData(0,0,21,15).data;
        return pixels.some((channel,i) => i % 4 === 0 && channel > 0);
      });
    }""")

    for page in pages:
        page.wait_for_selector("#submit")
        page.evaluate("""async () => {
          const {Game} = await import('/Game.js');
          const start = Game.prototype.start;
          Game.prototype.start = function() { window.game = this; starts++; start.call(this); };
        }""")
    port = 0
    for attempt in range(3):
        with server(port) as port:
            for page, name in zip(pages, ["Ada", "Ben", "Cam"]):
                if not attempt:
                    page.locator("summary").click()
                    page.fill("#serverAddress", f"ws://127.0.0.1:{port}/client/")
                    page.fill("#username", name)
                assert page.input_value("#username") == name
                page.click("#submit")
                page.wait_for_selector("#lobbyPanelDiv")
            a.get_by_role("button", name="Ben", exact=True).click()
            a.fill("dialog[open] input", "hello privately")
            a.get_by_text("Send privately", exact=True).click()
            b.get_by_text("[Private] Ada: hello privately", exact=True).wait_for()
            assert c.get_by_text("hello privately", exact=False).count() == 0
            a.get_by_text("Create Room", exact=True).click()
            a.wait_for_selector("#GameCanvas")
            for page in (b, c):
                page.click(".joinRoomButton")
                page.wait_for_selector("#GameCanvas")
            assert a.evaluate("starts") == attempt + 1
            if attempt == 0:
                a.click("#toggleSoundButton")
                a.check("text=Fewer effects")
                a.select_option('[aria-label="Controls"]', "alternate")
                a.locator('input[type="range"]').evaluate("""el => {
                  el.value = '21'; el.dispatchEvent(new Event('input'));
                }""")
            else:
                assert a.inner_text("#toggleSoundButton") == "Sound on"
                assert a.input_value('input[type="range"]') == "21"
            a.get_by_text("Start Game", exact=True).click()
            if not attempt:
                a.wait_for_function("game.room.status === 'countdown'")
            else:
                a.wait_for_function("game.mode === 'playing'")
                a.keyboard.down("w")
                a.wait_for_function("game.input.up")
                a.keyboard.up("w")
                a.evaluate("window.dispatchEvent(new Event('pageshow'))")
                a.wait_for_function("!game.gameNetLogic.network.waiting")
                if attempt == 2:
                    b.evaluate("game.sendUserDestroyed(0)")
                    a.wait_for_function("game.user.kills === 1")
                    c.evaluate("game.sendUserDestroyed(0)")
                    a.wait_for_function("game.gameNetLogic.session.rounds === 1")
                    assert a.evaluate("game.gameNetLogic.session") == {"rounds": 1, "wins": 1, "kills": 2}
        for page in pages:
            page.wait_for_selector("#loginPanelDiv")
            assert page.inner_text("#connection") == "Connection interrupted"
            assert page.evaluate("""game.frame === null && !game.gameNetLogic.network &&
              !game.gameNetLogic.session && game.gameNetLogic.clientUserManager.users.size === 0 &&
              game.gameNetLogic.clientRoomManager.rooms.length === 0""")
    a.reload()
    a.wait_for_selector("#submit")
    assert a.evaluate("""async () => {
      const {Effects} = await import('/Effects.js');
      const prefs = new Effects();
      return prefs.muted && prefs.volume === 0.21 && prefs.alternate && prefs.reduced;
    }""")
    assert not errors, errors


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticHandler) as http, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        executable = None if os.environ.get("PLAYWRIGHT_BUNDLED") else shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=executable)
        try:
            exercise(browser, f"http://127.0.0.1:{http.server_port}")
            print("Experience regressions passed")
        finally:
            browser.close()
            http.shutdown()

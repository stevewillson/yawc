"""Run from the repo root with Python Playwright, Chromium and Deno installed."""
import os
import shutil
import subprocess
import threading
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def local_servers():
    # Bind both servers to ephemeral loopback ports. Reuse the production
    # WebSocket handler without changing the deployed client's settings.
    script = """
      import {Server} from "./server/Server.ts";
      new Server().listen(0, "127.0.0.1");
    """
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticHandler) as http:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        server = subprocess.Popen([os.environ.get("DENO", "deno"), "eval", script],
                                  stdout=subprocess.PIPE, text=True)
        try:
            yield f"http://127.0.0.1:{http.server_port}", int(server.stdout.readline().rsplit(":", 1)[-1])
        finally:
            server.terminate()
            server.wait(timeout=5)
            http.shutdown()


def exercise(browser, url, port):
    request = browser.new_context().request
    # Both the static client and the WebSocket server serve the same icon.
    for origin in (url, f"http://127.0.0.1:{port}"):
        icon = request.get(f"{origin}/favicon.ico")
        assert icon.ok and icon.body().startswith(b"\x00\x00\x01\x00")
    errors = []

    def login(name):
        page = browser.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/GameSettings.js", lambda route: route.fulfill(
            content_type="application/javascript",
            body=f'''export class GameSettings {{
              static host="127.0.0.1"; static port={port};
              static socketType="ws"; static endpoint="client";
            }}'''))
        page.goto(url)
        # Observe real callbacks and count invocations sharing a frame timestamp.
        page.evaluate("""async () => {
          const {Game} = await import('/Game.js');
          const click = Game.prototype.processClick;
          window.clicks = 0;
          Game.prototype.processClick = function(...args) {
            clicks++;
            return click.apply(this, args);
          };
          const start = Game.prototype.start;
          const loop = Game.prototype.gameLoop;
          window.framesSeen = new Set();
          window.duplicates = 0;
          Game.prototype.start = function() {
            window.game = this;
            return start.call(this);
          };
          Game.prototype.gameLoop = function(t) {
            if (framesSeen.has(t)) duplicates++;
            framesSeen.add(t);
            return loop.call(this, t);
          };
        }""")
        page.fill("#username", name)
        page.click("#submit")
        page.wait_for_selector("#lobbyPanelDiv")
        return page

    def leave(page):
        page.get_by_text("Leave Room", exact=True).click()
        page.wait_for_selector("#lobbyPanelDiv")
        assert page.evaluate("game.frame === null && !document.querySelector('#GameCanvas')")

    def start(*pages):
        pages[0].get_by_text("Start Game", exact=True).click()
        for page in pages:
            page.wait_for_function("game.mode === 'playing'")
            assert page.evaluate("""game.room.userIds.filter(Boolean).every(id =>
              game.gameNetLogic.clientUserManager.users.get(id).gameOver === false)""")

    a, b = login("Ada"), login("Ben")
    a.get_by_text("Create Room", exact=True).click()
    a.wait_for_selector("#GameCanvas")
    b.click(".joinRoomButton")
    b.wait_for_selector("#GameCanvas")
    # Exercise every ship in a real match. A failed update can stop just
    # one client's animation loop while the other player keeps advancing.
    for score in range(1, 5):
        for page, ship in [(a, score - 1), (b, score + 3)]:
            page.evaluate("""ship => game.canvas.dispatchEvent(new MouseEvent('mousedown', {
              clientX: game.canvas.offsetLeft + game.intro_shipX + game.intro.width * (ship + 0.5) / 8,
              clientY: game.canvas.offsetTop + game.intro_shipY + 10
            }))""", ship)
            assert page.evaluate("game.user.userSprite.shipSelect") == ship
        start(a, b)
        for page in [a, b]:
            page.wait_for_function("game.cycle >= 12")
        # Verify the opponent actually receives fresh state in each round.
        b.evaluate("game.user.userSprite.health = game.user.userSprite.MAX_HEALTH / 2; game.sendState()")
        a.wait_for_function("""game.gameNetLogic.clientUserManager.users
            .get(game.room.userIds[1]).healthPercent === 50""")
        # Report a deterministic elimination through the game's normal socket.
        b.evaluate("game.sendUserDestroyed(0)")
        a.wait_for_function("game.mode === 'gameOver'")
        a.wait_for_function("game.mode === 'waiting' && game.room.status === 'idle'")
        assert a.evaluate("[game.user.wins, game.user.kills]") == [score, score]
        assert a.evaluate("framesSeen.size > 10 && duplicates === 0")
        assert b.evaluate("duplicates === 0")

    a.locator("#GameCanvas").dispatch_event("mousedown", {"clientX": 1, "clientY": 1})
    assert a.evaluate("clicks") == 5
    c = login("Cam")
    c.click(".joinRoomButton")
    c.wait_for_function("""window.game && game.gameNetLogic.clientUserManager.users
        .get(game.room.userIds[0]).wins === 4""")
    assert c.evaluate("game.gameNetLogic.clientUserManager.users.get(game.room.userIds[0]).kills") == 4
    # The sender leaves before the incoming banner expires.
    start(a, b, c)
    c.evaluate("game.usePowerup(18, 2, game.room.userIds[0])")
    a.wait_for_function("game.incomingCycle > 0")
    assert a.evaluate("""Array.from(game.gameNetLogic.clientUserManager.users
        .get(game.room.userIds[2]).portalSprite.powerupMap.values())[0].upgrade""") == 2
    leave(c)
    a.wait_for_function("game.room.userIds[2] === null")
    assert a.evaluate("game.incomingCycle > 0")
    a.wait_for_function("game.incomingCycle === 0")
    assert a.evaluate("game.mode === 'playing'")

    # Removing room zero must renumber both the join button and Cam's row.
    c.get_by_text("Create Room", exact=True).click()
    c.wait_for_selector("#GameCanvas")
    leave(b)
    b.get_by_text("Join Room 1", exact=True).wait_for()
    leave(a)
    b.wait_for_function("document.querySelectorAll('.joinRoomButton').length === 1")
    assert b.locator(".joinRoomButton").inner_text() == "Join Room 0"
    assert b.locator(".userElementRow", has_text="Cam").locator("td").nth(2).inner_text() == "0"
    leave(c)
    a.wait_for_selector(".joinRoomButton", state="detached")
    a.get_by_text("Create Room Options", exact=True).click()
    a.select_option('[name="players"]', "8")
    a.select_option('[name="size"]', "1")
    a.select_option('[name="mode"]', "balanced")
    a.fill('[name="password"]', "test-room")
    a.get_by_text("Create", exact=True).click()
    a.wait_for_selector("#GameCanvas")
    assert a.evaluate("game.room.roomId === game.gameNetLogic.roomId")
    assert a.evaluate("[game.user.wins, game.user.kills, game.orbitDistance]") == [0, 0, 150]
    b.wait_for_selector(".joinRoomButton")
    assert b.locator('.roomElementTable [id*="-slot"]').count() == 8
    b.once("dialog", lambda dialog: dialog.accept("test-room"))
    b.click(".joinRoomButton")
    b.select_option('[aria-label="Your team"]', "2")
    a.wait_for_function("game.gameNetLogic.clientUserManager.users.get(game.room.userIds[1]).teamId === 2")
    b.fill("#roomChatPanel input", "ready")
    b.press("#roomChatPanel input", "Enter")
    a.get_by_text("Ben: ready").wait_for()
    assert c.get_by_text("Ben: ready").count() == 0
    start(a, b)
    b.evaluate("game.sendUserDestroyed(0)")
    a.wait_for_function("game.mode === 'gameOver'")
    assert a.evaluate("game.winningUserString") == "Gold Team WON"
    leave(b)
    leave(a)
    assert not errors, errors


if __name__ == "__main__":
    with local_servers() as endpoints, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        try:
            exercise(browser, *endpoints)
            print("Browser regressions passed")
        finally:
            browser.close()

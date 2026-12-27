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
        page.goto(url)
        # Register the frame marker before Game.start schedules its first callback.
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
          const {frameProbe} = await import('/tests/frame-probe.js');
          window.loopProbe = frameProbe(callback => requestAnimationFrame(callback));
          Game.prototype.start = function() {
            window.game = this;
            return start.call(this);
          };
          Game.prototype.gameLoop = function(t) {
            loopProbe.record();
            return loop.call(this, t);
          };
        }""")
        page.locator("summary").click()
        page.fill("#serverAddress", f"ws://127.0.0.1:{port}/client/")
        page.fill("#username", name)
        page.click("#submit")
        page.wait_for_selector("#lobbyPanelDiv")
        return page

    def leave(page):
        page.get_by_text("Leave Room", exact=True).click()
        page.wait_for_selector("#lobbyPanelDiv")
        assert page.evaluate("loopProbe.duplicates === 0")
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
    assert a.locator("#lobbyPanelDiv").is_hidden()
    # Refresh the same profile twice during a room visit. The original row must stay
    # in place and rebuilding a populated panel must also work.
    a.wait_for_function("document.querySelectorAll('.userElementRow').length === 2")
    assert a.evaluate("""() => {
      const logic = game.gameNetLogic;
      const original = [...document.querySelectorAll('.userElementRow')];
      const user = logic.clientUserManager.users.get(original[0].id);
      const packet = JSON.stringify({type: 'userInfo', user: {
        userId: user.userId, username: user.username, rank: 8, clan: '<b>Pilots</b>'
      }});
      logic.processPackets(packet);
      logic.processPackets(packet);
      const rows = document.querySelectorAll('.userElementRow');
      return rows.length === 2 && original.every((row, i) => row === rows[i]) &&
        rows[0].cells[0].textContent === '<b>Pilots</b>' && rows[0].cells[3].textContent === '8' &&
        game.user.roomId === game.room.roomId;
    }""")
    # The creator is already in the listing when its join confirmation arrives.
    # A replay must leave the running game and its input handlers intact.
    assert a.evaluate("""() => {
      const current = game;
      const {roomId, userId, slot, shipType, teamId} = current.user;
      current.gameNetLogic.processPackets(JSON.stringify({
        type: 'joinRoom', roomId, userId, slot, shipType, teamId
      }));
      return game === current && game.frame !== null && game.room.numUsers() === 1;
    }""")
    b.click(".joinRoomButton")
    b.wait_for_selector("#GameCanvas")
    # Exercise every ship in a real match. A failed update can stop just
    # one client's animation loop while the other player keeps advancing.
    b.set_viewport_size({"width": 720, "height": 640})
    for score in range(1, 5):
        for page, ship in [(a, score - 1), (b, score + 3)]:
            page.evaluate("""ship => {
              const box = game.canvas.getBoundingClientRect();
              game.canvas.dispatchEvent(new MouseEvent('mousedown', {
                clientX: box.left + (game.intro_shipX + 50 * (ship + 0.5)) * box.width / game.canvas.width,
                clientY: box.top + (game.intro_shipY + 10) * box.height / game.canvas.height
              }));
            }""", ship)
            assert page.evaluate("game.user.userSprite.shipSelect") == ship
        before_calls = [page.evaluate("loopProbe.calls") for page in (a, b)]
        start(a, b)
        for page in [a, b]:
            page.wait_for_function("game.cycle >= 12")
        assert a.evaluate("""game.gameNetLogic.clientUserManager.users
            .get(game.room.userIds[1]).shipType""") == score + 3
        assert a.evaluate("game.world") == b.evaluate("game.world")
        # D is a tap for the first three specials and a held field on Flagship.
        b.keyboard.down("d")
        activation = [
            "ship.health < ship.MAX_HEALTH", "ship.form === 2",
            "ship.heatSeekerRounds === 2", "ship.isFiringAttractor",
        ][score - 1]
        b.wait_for_function("() => { const ship = game.user.userSprite; return " + activation + "; }")
        b.keyboard.up("d")
        if score == 1:
            a.keyboard.press("F3")
            assert a.evaluate("game.showStats")
            a.keyboard.down("ArrowUp")
            a.wait_for_function("game.user.userSprite.thrustCount > 0")
            a.evaluate("window.dispatchEvent(new Event('blur'))")
            a.wait_for_function("!game.input.up && game.user.userSprite.thrustCount === 0")
            a.keyboard.up("ArrowUp")
            before = b.evaluate("[game.cycle, game.canvas.clientWidth]")
            b.set_viewport_size({"width": 900, "height": 700})
            b.wait_for_function("game.cycle > " + str(before[0]))
            assert b.evaluate("game.canvas.clientWidth") != before[1]
        # Verify the opponent actually receives fresh state in each round.
        b.evaluate("game.user.userSprite.health = game.user.userSprite.MAX_HEALTH / 2; game.sendState()")
        a.wait_for_function("""game.gameNetLogic.clientUserManager.users
            .get(game.room.userIds[1]).healthPercent === 50""")
        # Report a deterministic elimination through the game's normal socket.
        b.evaluate("game.sendUserDestroyed(0)")
        a.wait_for_function("game.mode === 'gameOver'")
        a.wait_for_function("game.mode === 'waiting' && game.room.status === 'idle'")
        assert a.evaluate("[game.user.wins, game.user.kills]") == [score, score]
        assert a.evaluate("game.gameNetLogic.session") == {"rounds": score, "wins": score, "kills": score}
        assert a.evaluate("""performance.getEntriesByType('resource')
            .filter(entry => entry.name.includes('powerups-ex.png')).length""") == 2
        for page, previous in zip((a, b), before_calls):
            metrics = page.evaluate("({calls: loopProbe.calls, duplicates: loopProbe.duplicates})")
            assert metrics["calls"] - previous > 10 and metrics["duplicates"] == 0, metrics

    a.locator("#GameCanvas").dispatch_event("mousedown", {"clientX": 1, "clientY": 1})
    assert a.evaluate("clicks") == 5
    a.evaluate("""() => {
      const {lobbyPanel} = game.gameNetLogic.gamePanel;
      document.querySelector('#userListPanelDiv').replaceWith(lobbyPanel.userListPanel.toHtml());
    }""")
    assert a.locator(".userElementRow").count() == 2
    c = login("Cam")
    c.click(".joinRoomButton")
    c.wait_for_function("""window.game && game.gameNetLogic.clientUserManager.users
        .get(game.room.userIds[0]).wins === 4""")
    assert c.evaluate("game.gameNetLogic.clientUserManager.users.get(game.room.userIds[0]).kills") == 4
    # The sender leaves before the incoming banner expires.
    start(a, b, c)
    c.evaluate("""() => {
      game.addPowerup(18);
      game.sendState();
      game.user.userSprite.firePowerup();
      game.sendState();
      const shot = [...game.goodGuys.values()].find(sprite => sprite.isPowerup);
      const portal = game.gameNetLogic.clientUserManager.users.get(game.room.userIds[0]).portalSprite;
      shot.setLocation(portal.x, portal.y);
      shot.getShapeRect().setLocation(portal.x - 10, portal.y - 10);
      game.doCollisions();
    }""")
    a.wait_for_function("game.incomingCycle > 0")
    assert a.evaluate("""game.gameNetLogic.clientUserManager.users
        .get(game.room.userIds[2]).portalSprite.pendingAttacks[0].upgrade""") == 2
    leave(c)
    a.wait_for_function("game.room.userIds[2] === null")
    assert a.evaluate("game.incomingCycle > 0")
    a.wait_for_function("game.incomingCycle === 0")
    assert a.evaluate("game.mode === 'playing'")

    # Wait for the server to replace a temporary clan while chat retains focus.
    draft = c.locator("#chatPanelDiv input")
    draft.fill("unfinished")
    c.evaluate("""() => {
      const logic = game.gameNetLogic;
      const user = logic.clientUserManager.users.get(logic.userId);
      logic.processPackets(JSON.stringify({type: 'userInfo',
        user: {userId: user.userId, username: user.username, clan: 'temporary'}}));
      logic.network.listUsers();
    }""")
    c.wait_for_function("""document.querySelectorAll('.userElementRow').length === 3 &&
        !document.querySelector('#userListPanelTable').textContent.includes('temporary')""")
    assert draft.input_value() == "unfinished" and draft.evaluate("el => el === document.activeElement")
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
    # Cam was in the lobby when Ben switched to Blue.
    c.once("dialog", lambda dialog: dialog.accept("test-room"))
    c.click(".joinRoomButton")
    c.wait_for_selector("#GameCanvas")
    for page in (a, b, c):
        page.wait_for_function("""game.room.userIds[2] != null &&
            game.gameNetLogic.clientUserManager.users.get(game.room.userIds[1]).teamId === 2""")
    leave(c)
    a.wait_for_function("game.room.userIds[2] === null")
    start(a, b)
    b.evaluate("game.sendUserDestroyed(0)")
    a.wait_for_function("game.mode === 'gameOver'")
    assert a.evaluate("game.winningUserString") == "Gold Team WON"
    leave(b)
    leave(a)
    # A detached canvas and the old keyboard controller must be inert.
    for page in (a, b, c):
        assert page.evaluate("""() => {
          const before = clicks;
          game.canvas.dispatchEvent(new MouseEvent('mousedown'));
          const stats = game.showStats;
          document.dispatchEvent(new KeyboardEvent('keydown', {code: 'F3'}));
          return clicks === before && game.showStats === stats;
        }""")
    a.get_by_text("Logout", exact=True).click()
    a.wait_for_selector("#loginPanelDiv")
    assert a.locator("#lobbyPanelDiv, #roomPanelDiv").count() == 0
    assert not errors, errors


if __name__ == "__main__":
    with local_servers() as endpoints, sync_playwright() as pw:
        executable = None if os.environ.get("PLAYWRIGHT_BUNDLED") else shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=executable)
        try:
            exercise(browser, *endpoints)
            print("Browser regressions passed")
        finally:
            browser.close()

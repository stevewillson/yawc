"""Measure full client work in Chromium. Pass --screenshots to refresh README images."""
import os
import shutil
import sys
from browser import local_servers, sync_playwright


def profile(browser, url, port):
    pages = []
    errors = []

    def capture(page, name):
        if "--screenshots" in sys.argv:
            page.screenshot(path=f"readme_images/{name}_screenshot.png")

    for name in ("Nova", "Orion", "Luna", "Vega"):
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        pages.append(page)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        page.evaluate("""async () => {
          const {Game} = await import('/Game.js');
          const start = Game.prototype.start;
          Game.prototype.start = function() { window.game = this; start.call(this); };
        }""")
        page.locator("summary").click()
        page.fill("#serverAddress", f"ws://127.0.0.1:{port}/client/")
        page.fill("#username", name)
        page.click("#submit")
        page.wait_for_selector("#lobbyPanelDiv")
        if len(pages) == 1:
            page.get_by_text("Create Room", exact=True).click()
        else:
            if len(pages) == 4:
                page.wait_for_function("document.querySelectorAll('.roomElementTable td[style]').length === 3")
                capture(page, "lobby")
            page.click(".joinRoomButton")
        page.wait_for_selector("#GameCanvas")

    page = pages[0]
    page.bring_to_front()
    page.wait_for_function("game.room.numUsers() === 4")
    page.evaluate("""() => {
      const box = game.canvas.getBoundingClientRect();
      game.canvas.dispatchEvent(new MouseEvent('mousedown', {
        clientX: box.left + (game.intro_shipX + 325) * box.width / 960,
        clientY: box.top + (game.intro_shipY + 10) * box.height / 640
      }));
    }""")
    page.wait_for_function("game.zoomInIntro > 0 && game.userShipType === 6")
    page.wait_for_timeout(900)
    capture(page, "game_intro")
    page.get_by_text("Start Game", exact=True).click()
    page.wait_for_function("game.mode === 'playing' && game.cycle > 30")
    page.keyboard.down("Space")
    page.keyboard.press("d")
    page.wait_for_timeout(250)
    capture(page, "game")
    page.keyboard.up("Space")

    # Isolate the browser under test from other active animation loops.
    for peer in pages[1:]:
        peer.evaluate("cancelAnimationFrame(game.frame)")
    page.evaluate("""() => {
      cancelAnimationFrame(game.frame);
      game.user.userSprite.indestructible = true;
      game.resetClock();
    }""")
    for heavy in [False, True]:
        print(page.evaluate("""async heavy => {
          const {Sprite} = await import('/sprites/Sprite.js');
          const {ExplosionSprite} = await import('/sprites/ExplosionSprite.js');
          if (heavy) {
            // Fixed shapes keep the collision workload stable for every tick.
            for (let i = 0; i < 600; i++) {
              const s = new Sprite(10 + i % 30 * 40, 10 + Math.floor(i / 30) * 40, game);
              s.shapeRect.setBounds(s.x, s.y, 10, 10);
              s.damage = 0;
              s.setCollided = () => {};
              (i < 400 ? game.badGuys : game.goodGuys).set(s.spriteId, s);
            }
          }
          const samples = [];
          const start = performance.now();
          for (let i = 0; i < 210; i++) {
            await new Promise(requestAnimationFrame);
            const before = performance.now();
            if (heavy && i % 4 === 0) {
              const ship = game.user.userSprite;
              new ExplosionSprite(ship.x + 60, ship.y, game).addSelf();
              game.requestSidebar(true);
            }
            game.advanceFrame(game.lastTime + 1000 / 60);
            if (i >= 30) samples.push(performance.now() - before);
          }
          if (game.mode !== 'playing') throw Error('Match ended during sampling');
          samples.sort((a,b) => a-b);
          return {heavy, median: samples[90], p95: samples[170],
            callbacksPerSecond: 210000 / (performance.now() - start)};
        }""", heavy), flush=True)

    session = page.context.new_cdp_session(page)
    for count in range(50, 501, 50):
        page.evaluate("() => { for(let i=0;i<50;i++) { game.reset(); game.render(); } }")
        session.send("HeapProfiler.collectGarbage")
        print(count, session.send("Runtime.getHeapUsage")["usedSize"], flush=True)
    assert page.evaluate("""performance.getEntriesByType('resource')
      .filter(e => e.name.includes('powerups-ex.png')).length""") == 2
    assert not errors, errors


if __name__ == "__main__":
    with local_servers() as endpoints, sync_playwright() as pw:
        executable = None if os.environ.get("PLAYWRIGHT_BUNDLED") else shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=executable)
        try:
            profile(browser, *endpoints)
        finally:
            browser.close()

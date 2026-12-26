# Yet Another Wormhole Clone (yawc)

This project aims to re-create the CenterFleet Game Wormhole using Javascript
for in-browser gameplay.

The code is based on the Java repo:
https://bitbucket.org/harenbergsd/wormhole-redux/commits/

The client is written in Javascript and the server is a Deno server side
application written in Typescript.

Live experimental server at: https://yetanotherwormholeclone.com

Below are screenshots from the game

![yawc lobby screen](./readme_images/lobby_screenshot.png)

![yawc intro screen](./readme_images/game_intro_screenshot.png)

![yawc gameplay](./readme_images/game_screenshot.png)

## Playing a match

Pick a ship from the eight tiles before the countdown ends. Use Left and Right to turn, Up for thrust, Space for the main gun, and F to launch one stored powerup per press. Fire a powerup into an opponent's wormhole to send it. Rapid F presses queue up to the number of powerups in inventory. Losing focus releases the controls and cancels pending shots. F3 toggles the frame rate and sprite count.

| Ship | Special controls |
| --- | --- |
| Rabbit | One automatic cannon tracks nearby visible enemies. |
| Turtle | Press D to clear vulnerable targets in view. This costs 15 armor, requires more than 15 remaining, and recharges in five seconds. |
| Flash | Press D to alternate Tank and Squid hulls, movement and weapons. Switching preserves health, takes half a second to recharge and disables permanent upgrades. |
| Hunter | Press D to send 17 missiles toward a point 200 units ahead. They orbit for up to four seconds. The ship holds three salvos with a one-second firing cooldown, regenerates one every 20 seconds and refills from a heat-seeker pickup. |
| Flagship | Hold D to attract pickups and repel vulnerable enemies within 300 units. The field disables thrust, firing and both tracking cannons until released. |

The logical view is 960 × 640. Resizing changes the display scale without changing the simulation. Small, medium and large rooms use 1280 × 960, 1600 × 1120 and 1920 × 1280 arenas respectively. A nuke damages a ship once per blast, including when contact triggers the explosion.

Scarabs must get within 20 units to steal a pickup. Gunships alternate pursuit, flanking passes and retreats. An EMP disables special abilities for 150 simulation ticks (2.5 seconds) on first contact. Wormhole beams charge harmlessly for 45 ticks, then sweep a 1,200-unit path until they dissipate or their portal closes.

Update the client and server together. Protocol 1.3 rejects older clients at login. Refresh any cached game tabs after deployment. The server sends the selected ships at round start and matches outgoing powerups to launches or redirected attacks. Pickups and health are still simulated by the client.

## Running the game server

From the repository root, run `deno run --allow-net --allow-read=./favicon.ico server/main.ts`. The server uses port 6049 and serves the icon at `/favicon.ico`. The web client also references the icon from its static site root.

## Connecting a browser

Serve the client files from the repository root with a static HTTP server. For example, run `python3 -m http.server 8000` on a trusted LAN and open `http://192.168.1.157:8000/` if that is the host's LAN address. The game server runs separately on port 6049.

- HTTP pages default to `ws://<page-hostname>:6049/client/`.
- HTTPS pages default to `wss://<page-host-and-port>/client/`. Configure the web server to proxy WebSocket upgrades at that path.
- To use a different game server, expand **Server settings** on the login screen and enter a full address such as `ws://192.168.1.157:6049/client/`. HTTPS pages require `wss://`. Clear the field to restore the default.

## Regression tests

Run the server type check and multiplayer tests from the repository root with Deno 2.

```sh
deno check server/main.ts
deno test tests/*.mjs
```

The same test files also run under Node.js 24 with `node --test tests/*.mjs`.

The browser test needs Deno, Python 3, Playwright and Chromium. It starts temporary HTTP and WebSocket servers on loopback ports and directs the test browsers to them. Set `DENO` to the executable path if Deno is outside your PATH.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/browser.py
```

The browser test runs two rounds, reports eliminations through the game socket, and checks animation callbacks, mouse input, health updates, kills and wins. A third player joins to check the scoreboard. The players then switch to a private eight-slot room to check team selection, board size, room chat and team victory.

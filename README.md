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

## Running the game server

From the repository root, run `deno run --allow-net --allow-read=./favicon.ico server/main.ts`. The server uses port 6049 and serves the icon at `/favicon.ico`. The web client also references the icon from its static site root.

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

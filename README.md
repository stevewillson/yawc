# Yet Another Wormhole Clone (yawc)

A multiplayer space shooter for **2–8 players** in a web browser. Each pilot fights in a separate arena. The colored wormholes connect them. Fire a powerup through a rival’s wormhole to send trouble their way, and survive what they send back. The last pilot or team standing wins.

[Play on the experimental server](https://yetanotherwormholeclone.com) · [Host a game](#host-a-game) · [Controls](#controls)

![A Hunter fires a missile salvo below two visible wormholes.](readme_images/game_screenshot.png)

## Start a match

1. Enter a unique guest name and click **Login**. You don’t need an account.
2. Click **Join Room** next to an open slot, or click **Create Room** for a four-player, free-for-all match on a large board.
3. Click a ship tile before the countdown ends. **Wing** is a good first choice for its balance of speed and armor.
4. Once at least two players have joined, click **Start Game**. In team rooms, choose Gold or Blue before starting. Both teams need a player, and balanced teams need equal numbers.

![Lobby showing three pilots in Room 0, one open slot, the player list and lobby chat.](readme_images/lobby_screenshot.png)

Use **Create Room Options** to choose four or eight slots, a small, medium or large board, free-for-all or team play, and an optional password. Press **Enter** to send a message in the lobby or room chat.

Click another pilot’s name in the lobby to view their current room scores or send a private message. The lobby tracks your completed rounds, wins and kills until logout or disconnection.

If the connection drops, wait for the server to return and click **Login** again. Your name and address stay in the form. Reconnecting starts a fresh session. If artwork fails to load, numbered icons let you keep playing until you reload.

## Controls

| Key | Action |
| --- | --- |
| ← / → | Turn left or right |
| ↑ | Thrust forward |
| Space | Hold to fire the main gun |
| F | Launch the most recently collected offensive powerup |
| D | Activate your ship’s special ability, if equipped |
| F3 | Show or hide the frame rate and sprite count |

Choose **WAD · E special** in the room to turn with A and D, thrust with W and use your special with E. Space and F stay the same. **Fewer effects** hides stars and reduces explosion rings. The browser remembers the layout, effects, mute and volume settings when local storage is available.

**Your first attack.** Shoot a wormhole with the main gun until it drops a pickup. Fly over the pickup to collect it. Some items take effect immediately, such as extra health or a shield. Offensive items go into the five-slot inventory above the arena. Aim at the wormhole labeled with your opponent’s name and press **F**. The shot has to enter the wormhole to reach that player.

Rapid F presses queue shots up to the number of items you hold. Switching away from the game releases the controls and cancels queued shots.

## Choose a ship

The ships below appear in the same order as the tiles, from left to right. You can change ships between rounds.

![Ship selection with the seventh tile highlighted and the Hunter’s missile ability described.](readme_images/game_intro_screenshot.png)

| Ship | Armor | How to fly it |
| --- | ---: | --- |
| Tank | 280 | Start with upgraded guns and heavy armor. Allow extra time to accelerate. |
| Wing | 240 | Learn to line up shots and dodge return fire with a small, maneuverable hull. |
| Squid | 200 | Use strong thrusters to reach pickups quickly. |
| Rabbit | 180 | Keep moving while an automatic cannon tracks visible enemies. |
| Turtle | 250 | Press **D** to clear vulnerable targets in view. Costs 15 armor, requires more than 15 remaining and recharges in 5 seconds. |
| Flash | 190 | Press **D** to switch between Tank and Squid forms every 0.5 seconds. Health carries over, and permanent upgrades are disabled. |
| Hunter | 220 | Press **D** to fire 17 missiles that circle a point ahead for up to 4 seconds. Holds three salvos, fires once per second and recovers one salvo every 20 seconds. A heat-seeker pickup refills it. |
| Flagship | 300 | Hold **D** to draw in pickups and repel vulnerable enemies within 300 units. Release it to restore thrust, the main gun and both tracking cannons. |

### Survive incoming attacks

- **Scarabs** steal pickups within 20 units. Shoot a loaded Scarab before it reaches its wormhole to recover the item.
- **Gunships** pursue, flank and retreat. Watch for the next pass from the opposite side.
- **EMP pulses** disable special abilities for 2.5 seconds on first contact.
- **Wormhole beams** charge harmlessly for 0.75 seconds before sweeping a 1,200-unit path. Move out of the line of fire while the beam charges.
- **Nukes** detonate after eight seconds or on contact with your ship. Each blast can damage you once. You can also shoot a nuke into an opponent’s wormhole to send it back.

## Host a game

Install [Deno 2](https://deno.com/) and [Python 3](https://www.python.org/). Open two terminals in the repository root and leave both processes running.

**Terminal 1 — game server**

```sh
deno run --allow-net --allow-read=./favicon.ico server/main.ts
```

**Terminal 2 — web client**

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/) on the host. For a quick test, open a second tab, log in under a different name and join the same room.

### Connect from another computer

On a trusted LAN, replace `localhost` with the host’s LAN address. For example, if the host is `192.168.1.157`, open **`http://192.168.1.157:8000/`** on the other computer. Leave **Server settings** blank when both processes run on that host.

| Symptom | What to check |
| --- | --- |
| The page won’t load | Use port **8000** for the web page. Check that the static server is running and the host firewall allows LAN traffic to that port. |
| The page loads but login fails | Check the Deno process and TCP port **6049**. HTTP pages connect to `ws://<page-hostname>:6049/client/` by default. |
| The game server is on a different machine | Expand **Server settings** at login and enter the full WebSocket URL, such as `ws://192.168.1.157:6049/client/`. Clear it to restore the default. |
| The browser reports an incompatible version | Update the client and server together, then refresh cached tabs. Protocol 1.3 rejects older clients at login. |

For HTTPS hosting, proxy WebSocket upgrades at `/client/` to the game server. The browser defaults to `wss://<page-host-and-port>/client/` and requires a secure WebSocket connection. Use the Python static server only for local testing or a trusted LAN.

## Development

See the [architecture overview](docs/architecture.md), [WebSocket protocol](docs/protocol.md) and [review and CI guide](docs/quality.md).

The JavaScript client renders a 960 × 640 view. Resizing changes the display scale while the simulation stays at 60 ticks per second. Small, medium and large arenas measure 1280 × 960, 1600 × 1120 and 1920 × 1280 units.

The TypeScript server runs on Deno. It manages rooms, synchronizes ship choices and scores, and checks outgoing powerups against launches and redirects. The client simulates health and pickups.

### Tests and benchmarks

Run the type check and regression suite from the repository root.

```sh
deno check server/main.ts
deno test tests/*.mjs
deno run --allow-net=127.0.0.1 tests/endurance.js 10
```

The endurance check runs eight WebSocket clients through at least two rounds. The unit tests also run under Node.js 24 with `node --test tests/*.mjs`.

The browser suite starts temporary local servers and exercises all eight ships, rematches, scoring, chat and team play. It needs Deno, Python 3, Playwright and Chromium. Set `DENO` to the executable path if Deno is outside your `PATH`.

```sh
python3 -m pip install -r tests/requirements.txt
python3 -m playwright install chromium
python3 tests/browser.py
python3 tests/experience.py
python3 tests/frame_profile.py
python3 tests/heavy.py --runs 3 --compare tests/baseline.json
```

See the [benchmark guide](tests/heavy.md) for collision, wormhole rendering and combat scenarios.

## Origins

yawc is a browser recreation of CenterFleet’s *Wormhole*, based on the [Wormhole Redux Java project](https://bitbucket.org/harenbergsd/wormhole-redux/commits/).

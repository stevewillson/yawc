# How yawc runs a match

The browser runs the simulation for its own arena. The Deno server coordinates players, rooms and scores. Other players see state updates and attacks through the [WebSocket protocol](protocol.md). The server checks attack bookkeeping but cannot independently verify every pickup, collision or death.

## From login to the first frame

1. [index.js](../index.js) connects the login, lobby, room and game panels. [Network.js](../Network.js) sends JSON and [GameNetLogic.js](../GameNetLogic.js) dispatches events to the client managers and UI.
2. [Server.ts](../server/Server.ts) accepts WebSockets. Each [ServerThread](../server/ServerThread.ts) tracks a connection and associates it with a user after login. The user and room managers maintain shared membership.
3. [ServerRoomManager.ts](../server/ServerRoomManager.ts) controls the transition from idle through countdown to play. The start packet supplies teams and ship types indexed by slot.
4. [Game.js](../Game.js) owns the browser loop. Keep animation requests and input listeners paired across start and stop. A rematch must never leave two loops running.

## Simulation and rendering

The animation callback passes elapsed time to `advanceFrame`. The client advances at 60 ticks per second with at most six catch-up steps per frame. A display refresh can run zero or several ticks. Input edges must survive until consumed by the simulation.

During play, behavior updates precede collisions. Preserve traversal order when optimizing collision checks. Early rejection must account for attacks with special geometry, including beams and expanding nukes. [Polygon.js](../Polygon.js) describes local geometry. Translate positions consistently before testing overlaps.

The sprite maps use local symbols for identity. A network user ID identifies a player, while a room slot indexes teams, colors and scores. Slots can be reused after a disconnect. A player outside a room has a null slot.

A [sprite](../sprites/Sprite.js) keeps the owner's user ID separately from its palette slot. Computer and environmental effects have a null owner and use palette 8 by default. Mines and enemy bullets inherit the firing sprite's ownership. At impact, the client reports a slot only if the current occupant still matches that ID. The server checks room membership and opposing teams before awarding a kill. A projectile can outlive an eliminated player who remains in the room.

## Ending a round

The server checks for a winner after deaths and departures. Clients receive the result and update the scoreboard. Client animation timing and the server's return to idle are independent. Wait for room status before starting another match. An empty room is removed.

Run [browser tests](../tests/browser.py) for changes to input, rendering and rematches. Use the [endurance test](../tests/endurance.js) for connection or room lifecycle changes. See [quality checks](quality.md) for commands.

## Client responsibilities

The browser loads native modules from [index.js](../index.js). Serve the entire repository's client assets, including the `game/` directory, with their relative paths intact. The game helpers live under `game/` so deployments that proxy the entire `/client/` URL prefix to the WebSocket server can still serve them as static JavaScript. No bundle or protocol upgrade is required. Deploy these files together to avoid mixing old and new panel interfaces.

- [GamePanel](../GamePanel.js) owns navigation. The login panel is reused. Each session gets a lobby and each room visit gets a fresh [RoomPanel](../RoomPanel.js). Leaving stops the game before discarding the room. Logging out releases the lobby.
- [Network](../Network.js) manages the socket and JSON transport. [GameNetLogic](../GameNetLogic.js) dispatches events. [ClientUserManager](../ClientUserManager.js) updates profiles in place. [ClientRoomManager](../ClientRoomManager.js) validates membership before changing room slots and player state. Neither manager requires a DOM.
- [LobbyPanel](../LobbyPanel.js) sends accepted changes to [UserListPanel](../UserListPanel.js) and [RoomListPanel](../RoomListPanel.js). User IDs key rows and room IDs key cards. A profile refresh preserves row order, chat focus and membership. Room deletion renumbers later cards and their members. Room labels are never network identifiers.
- [ClientRoom](../ClientRoom.js) stores a validated snapshot and slots. [ClientUser](../ClientUser.js) stores the live player and draws the player's sidebar entry. UserInfo.js, UserState.js and sprites/ClientUser.js are compatibility exports of this same model.

## Game coordinator

[Game](../Game.js) coordinates room setup, simulation ticks, network events and the animation callback. Its public methods remain available to sprites and existing tests. The helpers use the same game state by reference.

| Module | Contract |
| --- | --- |
| [InputController](../game/InputController.js) | Bind handlers once, attach on entry and detach on exit. Preserve taps between ticks and convert CSS coordinates to logical pixels. |
| [GameClock](../game/GameClock.js) | Convert monotonic milliseconds to whole 60 Hz ticks. Carry fractions forward, limit catch-up to six ticks and draw ship previews at 20 Hz. |
| [GameLayout](../game/GameLayout.js) | Share logical viewport and ship cell dimensions between painting and hit testing. |
| [CollisionSystem](../game/CollisionSystem.js) | Traverse enemy and friendly maps in insertion order. Call the friendly handler first and preserve piercing behavior. |
| [GameRenderer](../game/GameRenderer.js) | Paint the world, overlays and preview in the existing order. Reuse visibility computed by the simulation. |
| [HUDRenderer](../game/HUDRenderer.js) | Refresh changed status bars and the optional FPS display. Repaint all sidebar rows when membership changes. |

The browser lint command checks root modules, client helpers and sprites. It permits browser globals and leaves legacy variable declarations alone. The clock is checked with JSDoc types independently of untyped browser modules.

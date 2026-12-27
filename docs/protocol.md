# WebSocket protocol 1.3

Each text frame contains one JSON object with a string `type`. The default endpoint is `ws://<page-hostname>:6049/client/` over HTTP or `wss://<page-host-and-port>/client/` over HTTPS. See [connection setup](../README.md#connect-from-another-computer).

[Network.js](../Network.js) builds requests. [ServerThread.ts](../server/ServerThread.ts) validates and dispatches them. Invalid messages may be silently ignored. The connection determines the sender. Update [Protocol.js](../Protocol.js) and deploy both ends together for incompatible changes.

### Input limits

[Protocol.js](../Protocol.js) bounds each JSON message to 16,384 UTF-16 code units before parsing. Usernames are trimmed and limited to 32 units. Passwords are compared exactly and may contain up to 128 units. Chat and in-game event text are trimmed and limited to 500 units. Empty usernames and messages are rejected.

Each connection starts with a budget of 480 messages and recovers 240 per second, up to 480. The server disconnects a client that exceeds the budget to avoid silently dropping part of a gameplay sequence. These are application-level limits after WebSocket delivery.

## Session and rooms

A minimal login looks like this.

```json
{"type":"login","username":"Pilot","clientVersion":1.3}
```

| Request | Server response or broadcast |
| --- | --- |
| `login` with a unique trimmed username and matching numeric version | `loginSuccess` with userId and username, or `loginFailure` with message |
| `listUsers`, `listRooms` | One `userInfo` with user or `roomInfo` with room per entry. Rooms include teams by slot and omit the password. |
| `createRoom` | Room settings include isRanked, hasPassword, password, isBigRoom, allShips, allPowerups, isTeamRoom, boardSize (1–3) and isBalancedRoom. Watch for room and membership updates. |
| `joinRoom` with roomId and password | `incorrectRoomPassword` or `joinRoom` with roomId, userId, slot, shipType and teamId. The `roomWins` snapshot contains roomId, numUsers and roomUsers entries with slot, winCount, killCount, teamId and shipType. Older servers may omit the last two fields. |
| `changeTeam` with teamId in an idle team room | `teamChange` with slot and teamId. Gold is 1, blue is 2 and unassigned is 0. |
| `startGame` with roomId | `roomStatusChange` with roomId, status and countdown. On success, `startGame` supplies roomId, teams and shipTypes. |
| `leaveRoom`, `logout` | Corresponding event with userId |
| `ping` after login | `pong` to the requesting socket only |
| `noop` | No application response required |

Supply boolean flags as JSON booleans. Omitted room flags default to false and boardSize defaults to 3. Balanced rooms require team play. For a private room, send a nonempty string password and set hasPassword to true. A public room takes an empty or omitted password.

The server reserves a slot before publishing a new room. The creator can appear in both the listing and the following join confirmation. Clients should open the game once, on confirmation. Slots are integers from zero to one less than the room capacity. New members can join only during idle. Leaving releases the slot and clears the player's inventory.

Room statuses are `idle`, `countdown`, `playing`, `gameOver` and `delete`. Use the latest membership before interpreting slot-indexed arrays.

## State and attacks

- Send `userState` with finite healthPercent (0–100), shipType (0–7) and powerups. Pack at most five items at the start of the array with optional trailing nulls. Optional numPowerups must match the occupied count. Outside play, send full health and empty inventory. During play, the ship is locked and a live player may append pickups. The server includes userId and slot in state broadcasts.
- Local pickups use types 0–5. Offensive types run from 6 through 19, capped at 16 in restricted rooms. Send `launchPowerup` with a nonnegative safe integer shotId unique among outstanding shots. The server takes the last inventory item. [ServerUser.ts](../server/ServerUser.ts) tracks up to 100 outstanding launches. Send `discardPowerup` with shotId on a miss.
- Send `sendPowerup` with toUserId, powerupType, shotId and optional upgradeLevel. Both players must be alive in the same active room and on opposing sides. Each accepted shot consumes its launch. Omitting shotId requires a previously received redirectable attack, a nuke (14) or Ghost Pud (18).
- The server broadcasts `receivePowerup` with fromUserId, toUserId, powerupType and b2. Only Ghost Pud uses b2 as an upgrade level (0–2). Its redirected form uses level 1.

## Results and messages

Send `userDestroyed` with killedBy set to a slot or null. The broadcast contains destroyedUserId, killerSlot and killCount. Self, teammate and unoccupied slots yield a null killerSlot and no kill credit. The elimination still counts. The server sends `gameEnd` with isTeamRoom, winnerSlot, wins and kills. In team games winnerSlot identifies the team. A value of -1 indicates no winner. Wait for the room to return to idle before a rematch.

Chat uses `lobbyMessage`, `roomMessage` or `privateMessage` with message (1–500 trimmed characters). Private requests also include toUserId. Received messages identify fromUserId. The separate `userEvent` packet carries eventString and is accepted only from a living player in an active round.

### Connection monitoring

Login has a 15-second deadline. Servers can advertise `heartbeat: true` in `loginSuccess` under protocol 1.3. Only then does the visible client probe immediately and 15 seconds after each reply. A missing reply after 10 seconds returns the player to login. Hidden tabs defer monitoring and probe again on return. A late timer after laptop sleep triggers a fresh probe. Reconnecting creates a new session.

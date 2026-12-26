# WebSocket protocol 1.3

Each text frame contains one JSON object with a string `type`. The default endpoint is `ws://<page-hostname>:6049/client/` over HTTP or `wss://<page-host-and-port>/client/` over HTTPS. See [connection setup](../README.md#connect-from-another-computer).

[Network.js](../Network.js) builds requests. [ServerThread.ts](../server/ServerThread.ts) validates and dispatches them. Invalid messages may be silently ignored. The connection determines the sender. Update [Protocol.js](../Protocol.js) and deploy both ends together for incompatible changes.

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
| `noop` | No application response required |

Room statuses are `idle`, `countdown`, `playing`, `gameOver` and `delete`. Use the latest membership before interpreting slot-indexed arrays.

## State and attacks

- Send `userState` with finite healthPercent (0–100), shipType (0–7) and powerups. Pack at most five items at the start of the array with optional trailing nulls. Optional numPowerups must match the occupied count. Outside play, send full health and empty inventory. During play, the ship is locked and a live player may append pickups. The server includes userId and slot in state broadcasts.
- Local pickups use types 0–5. Offensive types run from 6 through 19, capped at 16 in restricted rooms. Send `launchPowerup` with a nonnegative safe integer shotId unique among outstanding shots. The server takes the last inventory item. [ServerUser.ts](../server/ServerUser.ts) tracks up to 100 outstanding launches. Send `discardPowerup` with shotId on a miss.
- Send `sendPowerup` with toUserId, powerupType, shotId and optional upgradeLevel. Both players must be alive in the same active room and on opposing sides. Each accepted shot consumes its launch. Omitting shotId requires a previously received redirectable attack, a nuke (14) or Ghost Pud (18).
- The server broadcasts `receivePowerup` with fromUserId, toUserId, powerupType and b2. Only Ghost Pud uses b2 as an upgrade level (0–2). Its redirected form uses level 1.

## Results and messages

Send `userDestroyed` with killedBy set to a slot or null. The broadcast contains destroyedUserId, killerSlot and killCount. Self, teammate and unoccupied slots yield a null killerSlot and no kill credit. The elimination still counts. The server sends `gameEnd` with isTeamRoom, winnerSlot, wins and kills. In team games winnerSlot identifies the team. A value of -1 indicates no winner. Wait for the room to return to idle before a rematch.

Chat uses `lobbyMessage`, `roomMessage` or `privateMessage` with message (1–500 trimmed characters). Private requests also include toUserId. Received messages identify fromUserId. The separate `userEvent` packet carries eventString.

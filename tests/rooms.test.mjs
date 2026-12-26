import test from "node:test";
import assert from "node:assert/strict";
import { Server } from "../server/Server.ts";
import { ServerThread } from "../server/ServerThread.ts";
import { ServerRoom } from "../server/ServerRoom.ts";
import { ServerUser } from "../server/ServerUser.ts";
import { Team } from "../server/Team.ts";
import { Game } from "../Game.js";
import { GameNetLogic } from "../GameNetLogic.js";

function fixture(count, team = false, balanced = false) {
  // Exercise the real broadcasts without opening a listening socket.
  const server = new Server();
  const manager = server.roomManager;
  const timers = [];
  manager.sleep = () => new Promise((resolve) => timers.push(resolve));
  const room = new ServerRoom(false, "", false, true, true, team, 1, balanced);
  manager.addRoom(room);
  const clients = Array.from({ length: count }, (_, i) => {
    const packets = [];
    const client = new ServerThread(server, {
      readyState: WebSocket.OPEN,
      send: (data) => packets.push(JSON.parse(data)),
    });
    client.packets = packets;
    server.clients.set(client.clientId, client);
    client.user = new ServerUser(client.clientId, "player" + i);
    server.userManager.addUser(client.user);
    manager.addUserToRoom(room.roomId, client.user.userId);
    return client;
  });
  async function tick() {
    assert.ok(timers.length);
    timers.shift()();
    await Promise.resolve();
  }
  async function start() {
    const started = clients[0].receiveStartGame(room);
    await tick();
    await started;
    assert.equal(room.status, "playing");
  }
  return { clients, start, room, tick, manager };
}

test("rematches reset survivors and duplicate deaths cannot award extra wins", async () => {
  const { clients: [a, b, c], start, room, tick } = fixture(3);
  for (let round = 1; round <= 2; round++) {
    await start();
    a.receiveUserDestroyed({});
    a.receiveUserDestroyed({});
    assert.equal(room.status, "playing");
    b.receiveUserDestroyed({});
    c.receiveUserDestroyed({});
    assert.equal(room.status, "gameOver");
    assert.deepEqual(room.wins, [0, 0, round, 0]);
    await tick();
    assert.equal(room.status, "idle");
  }
});

test("disconnect awards the remaining player a win", async () => {
  const { clients: [a, b], start, room } = fixture(2);
  await start();
  a.socket.onclose();
  assert.equal(room.status, "gameOver");
  assert.equal(b.packets.find((p) => p.type === "gameEnd").winnerSlot, 1);
});

test("deletion during game over reaches the client and cancels delayed idle", async () => {
  const { clients: [a, b], start, room, tick, manager } = fixture(2);
  await start();
  a.receiveUserDestroyed({});
  a.receiveLeaveRoom();
  b.receiveLeaveRoom();
  assert.equal(manager.rooms.size, 0);
  await tick();
  const packet = b.packets.at(-1);
  assert.equal(packet.status, "delete");
  const logic = new GameNetLogic({});
  logic.clientRoomManager.rooms.push({ roomId: room.roomId, setStatus() {} });
  logic.processPackets(JSON.stringify(packet));
  assert.equal(logic.clientRoomManager.rooms.length, 0);
});

test("countdown rechecks membership and ignores a deleted room", async () => {
  for (const empty of [true, false]) {
    const { clients: [a, b], room, tick } = fixture(2);
    a.receiveStartGame(room);
    a.receiveStartGame(room);
    b.receiveLeaveRoom();
    if (empty) a.receiveLeaveRoom();
    await tick();
    assert.equal(a.packets.at(-1).status, empty ? "delete" : "idle");
  }
});

test("team changes reach client and balanced games require equal teams", async () => {
  const { clients: [a, b, c, d], room, start } = fixture(4, true, true);
  await a.receiveStartGame(room);
  assert.equal(room.status, "idle");
  d.receiveChangeTeam({ teamId: Team.BLUETEAM });
  const user = { userId: d.user.userId };
  const game = {
    requestSidebar: Game.prototype.requestSidebar,
    gameNetLogic: {
      userId: user.userId,
      roomId: room.roomId,
      clientRoomManager: { getRoomById: () => room },
      clientUserManager: { users: new Map([[user.userId, user]]) },
    },
  };
  Game.prototype.handleGamePacket.call(game, a.packets.at(-1));
  assert.equal(game.teamId, Team.BLUETEAM);
  await a.receiveStartGame(room);
  assert.equal(room.status, "idle");
  c.receiveChangeTeam({ teamId: Team.BLUETEAM });
  await start();
  a.receiveUserDestroyed({});
  c.receiveUserDestroyed({});
  d.receiveUserDestroyed({});
  assert.deepEqual(room.wins, [1, 1, 0, 0]);
  assert.equal(room.winnerSlot, Team.GOLDTEAM);
});

test("uneven teams can win with multiple survivors", async () => {
  const { clients: [a, b, c], room, start } = fixture(3, true);
  c.receiveChangeTeam({ teamId: Team.BLUETEAM });
  await start();
  b.receiveChangeTeam({ teamId: Team.BLUETEAM });
  assert.equal(b.user.teamId, Team.GOLDTEAM);
  c.receiveLeaveRoom();
  assert.equal(room.status, "gameOver");
  assert.deepEqual(a.packets.find((p) => p.type === "gameEnd").wins, [
    1,
    1,
    0,
    0,
  ]);
});

test("team result synchronizes the client scoreboard and winner label", async () => {
  const { clients: [a, b, c], room, start } = fixture(3, true);
  c.receiveChangeTeam({ teamId: Team.BLUETEAM });
  await start();
  c.receiveUserDestroyed({});
  const users = new Map(
    [a, b, c].map((client) => [client.user.userId, { wins: 0 }]),
  );
  const game = {
    requestSidebar: Game.prototype.requestSidebar,
    gameNetLogic: {
      roomId: room.roomId,
      clientUserManager: { users },
      clientRoomManager: { getRoomById: () => room },
    },
  };
  const result = a.packets.find((p) => p.type === "gameEnd");
  Game.prototype.handleGamePacket.call(game, result);
  assert.equal(game.winningUserString, "Gold Team WON");
  assert.deepEqual([...users.values()].map((user) => user.wins), [1, 1, 0]);
});

test("slot zero receives each kill once and late joiners get the complete scoreboard", async () => {
  const { clients: [a, b, c], start, tick, room } = fixture(3);
  await start();
  b.receiveUserDestroyed({ killedBy: 0 });
  b.receiveUserDestroyed({ killedBy: 0 });
  c.receiveUserDestroyed({ killedBy: 0 });
  assert.deepEqual(room.kills, [2, 0, 0, 0]);
  assert.deepEqual(
    a.packets.find((p) => p.type === "gameEnd").kills,
    room.kills,
  );
  await tick();
  c.receiveLeaveRoom();
  c.receiveJoinRoom({ roomId: room.roomId, password: "" });
  const scores = c.packets.at(-1);
  assert.equal(scores.type, "roomWins");
  assert.equal(scores.roomId, room.roomId);
  assert.equal(scores.numUsers, 3);
  assert.deepEqual(scores.roomUsers[0], { slot: 0, teamId: 0, shipType: 1, winCount: 1, killCount: 2 });
  a.receiveLeaveRoom();
  a.receiveJoinRoom({ roomId: room.roomId, password: "" });
  assert.deepEqual(a.packets.at(-1).roomUsers[0], {
    slot: 0,
    teamId: 0,
    shipType: 1,
    winCount: 0,
    killCount: 0,
  });
});

test("environmental deaths, self eliminations and empty slots earn no kills", async () => {
  for (const killedBy of [null, undefined, 0, 3, 10, -1]) {
    const { clients: [a, b], start, room } = fixture(2);
    await start();
    a.receiveUserDestroyed({ killedBy });
    assert.deepEqual(room.kills, [0, 0, 0, 0]);
    assert.equal(
      b.packets.find((p) => p.type === "userDestroyed").killerSlot,
      null,
    );
    assert.equal(room.winnerSlot, 1);
  }
});

test("a delayed room scoreboard cannot overwrite a different room", () => {
  const logic = new GameNetLogic({ roomPanel: { game: Object.create(Game.prototype) } });
  logic.roomId = "current";
  logic.clientRoomManager.rooms.push({
    roomId: "current",
    getUserId: () => "player",
  });
  const user = { wins: 0, kills: 0 };
  logic.clientUserManager.users.set("player", user);
  const scores = {
    type: "roomWins",
    roomUsers: [{ slot: 0, winCount: 2, killCount: 5 }],
  };
  logic.processPackets(JSON.stringify({ ...scores, roomId: "old" }));
  assert.deepEqual([user.wins, user.kills], [0, 0]);
  logic.processPackets(JSON.stringify({ ...scores, roomId: "current" }));
  assert.deepEqual([user.wins, user.kills], [2, 5]);
});

function launch(client, type, shotId) {
  client.receiveUserState({ healthPercent: 100, shipType: client.user.shipType, powerups: [type] });
  client.processPackets(JSON.stringify({ type: "launchPowerup", shotId }));
  client.receiveUserState({ healthPercent: 100, shipType: client.user.shipType, powerups: [] });
}

test("Ghost Pud upgrades reach recipients and unsupported levels default to zero", async () => {
  const { clients: [sender, recipient], start } = fixture(2);
  await start();
  for (
    const [powerupType, upgradeLevel, expected] of [
      [18, 2, 2],
      [18, 1, 1],
      [18, undefined, 0],
      [18, -1, 0],
      [18, 3, 0],
      [18, 1.5, 0],
      [14, 2, 0],
    ]
  ) {
    const shotId = recipient.packets.length;
    launch(sender, powerupType, shotId);
    sender.receivePowerup({
      shotId, powerupType,
      upgradeLevel,
      toUserId: recipient.user.userId,
    });
    const packet = recipient.packets.at(-1);
    assert.equal(packet.type, "receivePowerup");
    assert.equal(packet.b2, expected);
  }
});

test("invalid ship IDs never reach other players or overwrite the last valid choice", () => {
  const { clients: [a, b] } = fixture(2);
  a.receiveUserState({ healthPercent: 100, shipType: 7 });
  const count = b.packets.length;
  assert.equal(b.packets.at(-1).shipType, 7);
  for (const shipType of [-1, 8, 10, 1.5, "2", null, undefined]) {
    a.receiveUserState({ healthPercent: 100, shipType });
  }
  assert.equal(a.user.shipType, 7);
  assert.equal(b.packets.length, count);
});

test("attacks require a live opponent in the same active room", async () => {
  const { clients: [a, b, c], start, room } = fixture(3);
  const attack = (powerupType = 14, toUserId = b.user.userId) =>
    a.receivePowerup({ powerupType, toUserId, shotId: 1 });
  const received = () => b.packets.filter(p => p.type === "receivePowerup").length;
  attack();
  await start();
  launch(a, 14, 1);
  for (const type of [0, 5, 20, -1, 6.5, "6", null]) attack(type);
  attack(6, a.user.userId);
  attack(6, "absent");
  room.isTeamRoom = true;
  a.user.teamId = b.user.teamId = Team.GOLDTEAM;
  c.user.teamId = Team.BLUETEAM;
  attack();
  assert.equal(received(), 0);
  room.isTeamRoom = false;
  attack();
  assert.equal(received(), 1);
  launch(a, 14, 1);
  b.receiveUserDestroyed({});
  attack();
  b.receivePowerup({ powerupType: 14, toUserId: a.user.userId });
  assert.equal(received(), 1);
});

test("round start restores slot selections after an elimination and locks active hulls", async () => {
  const { clients: [a, b], start, tick } = fixture(2);
  await start();
  a.receiveUserDestroyed({});
  await tick();
  a.receiveUserState({ healthPercent: 100, shipType: 6 });
  await start();
  assert.deepEqual(b.packets.at(-1).shipTypes, [6, 1, null, null]);
  const before = b.packets.length;
  a.receiveUserState({ healthPercent: 100, shipType: 2 });
  assert.equal(a.user.shipType, 6);
  assert.equal(b.packets.length, before);
});

test("health and inventory snapshots must respect capacity, room rules and stack order", async () => {
  const { clients: [a, b], start, room } = fixture(2);
  room.allPowerupsAllowed = false;
  await start();
  const state = data => a.receiveUserState({ healthPercent: 100, shipType: 1, ...data });
  const before = b.packets.length;
  for (const healthPercent of [-1, 101, NaN, Infinity, null, "50"]) state({ healthPercent });
  for (const powerups of [null, {}, [6, 7, 8, 9, 10, 11], [6, null, 7],
    [5], [17], [18], [19], [20], [6.5], ["6"]]) state({ powerups });
  state({ powerups: [6], numPowerups: 2 });
  assert.equal(b.packets.length, before);
  state({ healthPercent: 42.5, powerups: [16, 7, null, null, null], numPowerups: 2 });
  state({ powerups: [16] });
  state({ powerups: [7, 16] });
  assert.equal(b.packets.length, before + 1);
  assert.equal(b.packets.at(-1).healthPercent, 42.5);
});

test("portal delivery spends one matching launch or redirect and expires at round end", async () => {
  const { clients: [a, b], start, tick } = fixture(2);
  await start();
  const send = (type, shotId) => a.receivePowerup({
    toUserId: b.user.userId, powerupType: type, shotId,
  });
  const count = client => client.packets.filter(p => p.type === "receivePowerup").length;
  send(14, 1);
  send(14);
  launch(a, 14, 1);
  send(6, 1);
  assert.equal(count(b), 0);
  send(14, 1);
  send(14, 1);
  assert.equal(count(b), 1);
  for (let i = 0; i < 2; i++) b.receivePowerup({ powerupType: 14, toUserId: a.user.userId });
  assert.equal(count(b), 2);
  launch(a, 6, 2);
  a.processPackets(JSON.stringify({ type: "discardPowerup", shotId: 2 }));
  send(6, 2);
  assert.equal(count(b), 2);
  launch(a, 18, 3);
  b.receiveUserDestroyed({});
  await tick();
  await start();
  send(18, 3);
  send(14);
  assert.equal(count(b), 2);
});

test("roster changes always clear stale rows, even when the remaining users are clean", () => {
  const game = Object.create(Game.prototype);
  const logic = new GameNetLogic({ roomPanel: { game } });
  logic.userId = "local";
  logic.roomId = "room";
  const remote = { roomId: "room" };
  logic.clientUserManager.users.set("remote", remote);
  // Isolate packet handling from the lobby DOM.
  for (const manager of [logic.clientUserManager, logic.clientRoomManager]) {
    manager.addUserToRoom = manager.removeUserFromRoom = () => true;
  }
  for (const type of ["joinRoom", "leaveRoom"]) {
    game.refreshAll = game.refreshOtherBar = false;
    logic.processPackets(JSON.stringify({ type, roomId: "room", userId: "remote", slot: 1 }));
    assert.ok(game.refreshAll && game.refreshOtherBar);
  }
});

test("Ghost Pud redirects are limited to the number of enemies received", async () => {
  const { clients: [a, b], start } = fixture(2);
  await start();
  launch(a, 18, 1);
  a.receivePowerup({ powerupType: 18, shotId: 1, upgradeLevel: 2, toUserId: b.user.userId });
  for (let i = 0; i < 4; i++) {
    b.receivePowerup({ powerupType: 18, upgradeLevel: 2, toUserId: a.user.userId });
  }
  const attacks = a.packets.filter(p => p.type === "receivePowerup" && p.fromUserId === b.user.userId);
  assert.deepEqual(attacks.map(p => p.b2), [1, 1, 1]);
});

test("team deaths count once and credit only an opposing player", async () => {
  for (const killedBy of [0, 2, null]) {
    const { clients: [a, b, c], room, start } = fixture(3, true);
    c.receiveChangeTeam({ teamId: Team.BLUETEAM });
    await start();
    b.receiveUserDestroyed({ killedBy });
    b.receiveUserDestroyed({ killedBy: 2 });
    assert.equal(b.user.isAlive, false);
    assert.deepEqual(room.kills, [0, 0, killedBy === 2 ? 1 : 0, 0]);
    const deaths = a.packets.filter(p => p.type === "userDestroyed");
    assert.equal(deaths.length, 1);
    assert.equal(deaths[0].killerSlot, killedBy === 2 ? 2 : null);
    assert.equal(deaths[0].killCount, killedBy === 2 ? 1 : 0);
  }
});

test("late join updates stale teams and ships before the countdown", () => {
  const { clients: [, b, c], room } = fixture(3, true);
  c.receiveLeaveRoom();
  b.receiveChangeTeam({ teamId: Team.BLUETEAM });
  b.receiveUserState({ healthPercent: 100, shipType: 7 });
  c.receiveJoinRoom({ roomId: room.roomId, password: "" });
  const logic = new GameNetLogic({ roomPanel: { game: Object.create(Game.prototype) } });
  logic.roomId = room.roomId;
  logic.userId = c.user.userId;
  logic.clientRoomManager.rooms.push({
    roomId: room.roomId,
    getUserId: slot => room.userIds[slot],
  });
  const player = { teamId: Team.GOLDTEAM, shipType: 1 };
  const local = { teamId: Team.GOLDTEAM, shipType: 3 };
  logic.clientUserManager.users.set(c.user.userId, local);
  logic.clientUserManager.users.set(b.user.userId, player);
  logic.processPackets(JSON.stringify(c.packets.at(-1)));
  assert.deepEqual([player.teamId, player.shipType], [Team.BLUETEAM, 7]);
  assert.equal(local.shipType, 3);
});

test("a disconnect during countdown cancels the start without leaving stale membership", async () => {
  const { clients: [a, b], room, tick } = fixture(2);
  a.receiveStartGame(room);
  b.socket.onclose();
  await tick();
  assert.equal(room.status, "idle");
  assert.equal(room.numUsers(), 1);
  assert.equal(room.userIds[1], null);
  assert.equal(a.packets.some(p => p.type === "startGame"), false);
});

test("malformed elimination credit cannot prevent the death being recorded", async () => {
  const { clients: [a, b], room, start } = fixture(2);
  await start();
  a.processPackets(JSON.stringify({ type: "userDestroyed", killedBy: { toString: null } }));
  assert.equal(room.status, "gameOver");
  assert.equal(room.winnerSlot, 1);
  assert.equal(b.packets.find(p => p.type === "userDestroyed").killerSlot, null);
  assert.deepEqual(room.kills, [0, 0, 0, 0]);
});

test("an eliminated opponent can earn credit for a projectile still in flight", async () => {
  const { clients: [a, b, c], room, start } = fixture(3);
  await start();
  a.receiveUserDestroyed({ killedBy: null });
  b.receiveUserDestroyed({ killedBy: 0 });
  assert.equal(room.kills[0], 1);
  assert.equal(room.winnerSlot, c.user.slot);
});

test("a round without a surviving side displays a draw", () => {
  for (const isTeamRoom of [false, true]) {
    const room = { userIds: [] };
    const game = Object.assign(Object.create(Game.prototype), {
      gameNetLogic: { clientRoomManager: { getRoomById: () => room } },
    });
    game.handleGamePacket({ type: "gameEnd", isTeamRoom, winnerSlot: -1 });
    assert.equal(game.winningUserString, "DRAW");
  }
});

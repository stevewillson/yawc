// Run the real Deno server and eight WebSocket clients on an ephemeral port.
// The timer is a minimum duration. Always complete the last round and teardown.
import assert from "node:assert/strict";
import { Server } from "../server/Server.ts";
import { PROTOCOL_VERSION } from "../Protocol.js";

const seconds = Number(Deno.args[0] ?? 10);
assert(
  Number.isFinite(seconds) && seconds >= 0,
  "Expected a duration in seconds",
);
const server = new Server();
const listener = server.listen(0, "127.0.0.1");
const url = `ws://127.0.0.1:${listener.addr.port}/client/`;
const sockets = new Set();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let round = 0;
let packets = 0;
let failure;
let peakHeap = 0;
const started = performance.now();

async function until(condition, description) {
  const deadline = performance.now() + 10000;
  while (!condition()) {
    if (failure) throw failure;
    if (performance.now() > deadline) {
      throw new Error(`Round ${round} timed out waiting for ${description}`);
    }
    await pause(10);
  }
  if (failure) throw failure;
}

async function connect(index) {
  const socket = new WebSocket(url);
  sockets.add(socket);
  const peer = {
    socket,
    attacks: 0,
    starts: 0,
    ends: 0,
    states: 0,
    send(type, fields = {}) {
      socket.send(JSON.stringify({ type, ...fields }));
    },
  };
  socket.onopen = () =>
    peer.send("login", {
      username: "pilot-" + index,
      clientVersion: PROTOCOL_VERSION,
    });
  socket.onerror = () =>
    failure = new Error("WebSocket error for pilot " + index);
  socket.onclose = () => sockets.delete(socket);
  socket.onmessage = (event) => {
    packets++;
    const p = JSON.parse(event.data);
    switch (p.type) {
      case "loginFailure":
        failure = new Error(p.message);
        break;
      case "loginSuccess":
        peer.id = p.userId;
        break;
      case "joinRoom":
        if (p.userId === peer.id) {
          peer.room = p.roomId;
          peer.slot = p.slot;
        }
        break;
      case "roomStatusChange":
        peer.status = p.status;
        break;
      case "startGame":
        peer.starts++;
        break;
      case "userState":
        peer.states++;
        break;
      case "receivePowerup":
        if (p.toUserId === peer.id) peer.attacks++;
        break;
      case "gameEnd":
        peer.ends++;
        peer.result = p;
        break;
    }
  };
  await until(() => peer.id, "login");
  return peer;
}

try {
  const peers = await Promise.all(
    Array.from({ length: 8 }, (_, i) => connect(i)),
  );
  const host = peers[0];
  host.send("createRoom", {
    isRanked: false,
    hasPassword: false,
    password: "",
    isBigRoom: true,
    allShips: true,
    allPowerups: true,
    isTeamRoom: false,
    boardSize: 3,
    isBalancedRoom: false,
  });
  await until(() => host.room, "room creation");
  async function join(peer, slot) {
    peer.send("joinRoom", { roomId: host.room, password: "" });
    await until(() => peer.room === host.room, "room entry");
    assert.equal(peer.slot, slot);
  }
  for (let i = 1; i < peers.length; i++) await join(peers[i], i);

  do {
    round++;
    for (const p of peers) {
      p.starts =
        p.ends =
        p.attacks =
        p.states =
          0;
    }
    host.send("startGame", { roomId: host.room });
    await until(
      () => peers.every((p) => p.starts === 1),
      "eight start packets",
    );

    // Exercise both the inventory and the attack routes before anyone leaves.
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      p.send("userState", { healthPercent: 95, powerups: [8], shipType: 1 });
      p.send("launchPowerup", { shotId: round });
      p.send("userState", { healthPercent: 95, powerups: [], shipType: 1 });
      p.send("sendPowerup", {
        powerupType: 8,
        shotId: round,
        toUserId: peers[(i + 1) % peers.length].id,
      });
    }
    await until(
      () => peers.every((p) => p.attacks === 1 && p.states === 16),
      "state and attacks",
    );
    peers[7].socket.close();
    await until(() => server.clients.size === 7, "disconnect cleanup");
    for (const p of peers.slice(1, 7)) p.send("userDestroyed", { killedBy: 0 });
    await until(
      () => peers.slice(0, 7).every((p) => p.ends === 1 && p.status === "idle"),
      "rematch",
    );
    for (const p of peers.slice(0, 7)) {
      assert.equal(p.result.winnerSlot, 0);
      assert.equal(p.result.wins[0], round);
      assert.equal(p.result.kills[0], 6 * round);
    }
    peers[7] = await connect(7);
    await join(peers[7], 7);
    assert.equal(server.clients.size, 8);
    assert.equal(server.userManager.users.size, 8);
    assert.equal(server.roomManager.rooms.size, 1);
    peakHeap = Math.max(peakHeap, Deno.memoryUsage().heapUsed);
    if (round % 10 === 0) console.log({ round, packets, peakHeap });
  } while (round < 2 || performance.now() - started < seconds * 1000);

  for (const peer of peers) peer.socket.close();
  await until(
    () =>
      !sockets.size && !server.clients.size &&
      !server.userManager.users.size && !server.roomManager.rooms.size,
    "empty server",
  );
  console.log("Endurance passed", { rounds: round, packets, peakHeap });
} finally {
  for (const socket of sockets) socket.close();
  await listener.shutdown();
}

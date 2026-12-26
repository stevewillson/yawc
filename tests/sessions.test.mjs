import { PROTOCOL_VERSION } from "../Protocol.js";
import test from "node:test";
import assert from "node:assert/strict";
import { Server } from "../server/Server.ts";
import { ServerThread } from "../server/ServerThread.ts";

function setup() {
  const server = new Server();
  function connect() {
    const packets = [];
    const socket = {
      readyState: WebSocket.OPEN,
      send(data) {
        packets.push(JSON.parse(data));
      },
      close() {
        this.onclose();
      },
    };
    new ServerThread(server, socket);
    const send = (type, fields = {}) =>
      socket.onmessage({ data: JSON.stringify({ type, ...fields }) });
    const login = (username, clientVersion = PROTOCOL_VERSION) =>
      send("login", { username, clientVersion });
    return { packets, send, login, socket };
  }
  return { server, connect };
}

test("only accepted logins enter broadcasts, rejected clients can retry", () => {
  const { server, connect } = setup();
  const a = connect(), b = connect();
  a.login("Ada");
  b.send("listUsers");
  b.socket.onmessage({ data: "invalid" });
  assert.equal(b.packets.length, 0);
  b.login(" Ada ");
  b.login("Ben", 0);
  b.login(" ");
  assert.deepEqual(b.packets.map((p) => p.type), Array(3).fill("loginFailure"));
  assert.equal(server.clients.size, 1);
  b.login("Ben");
  b.login("Extra");
  assert.equal(server.userManager.users.size, 2);
  assert.equal(b.packets[3].type, "loginSuccess");
});

test("logout followed by close removes the player once and frees their name", () => {
  const { server, connect } = setup();
  const a = connect(), b = connect();
  a.login("Ada");
  b.login("Ben");
  b.send("logout");
  b.socket.close();
  assert.equal(a.packets.filter((p) => p.type === "logout").length, 1);
  assert.equal(server.clients.size, 1);
  const c = connect();
  c.login("Ben");
  assert.equal(c.packets[0].type, "loginSuccess");
});

test("lobby chat trims input, ignores empty and oversized messages, and echoes to sender", () => {
  const { connect } = setup();
  const a = connect(), b = connect();
  a.login("Ada");
  b.login("Ben");
  for (const message of [null, " ", "x".repeat(501), " Hi "]) {
    a.send("lobbyMessage", { message });
  }
  for (const client of [a, b]) {
    assert.deepEqual(client.packets.filter((p) => p.type === "lobbyMessage"), [
      { type: "lobbyMessage", message: "Hi", fromUserId: a.packets[0].userId },
    ]);
  }
});

test("room listings omit the password and joining still checks it", () => {
  const { connect } = setup();
  const a = connect(), b = connect();
  a.login("Ada");
  b.login("Ben");
  a.send("createRoom", { hasPassword: true, password: "test" });
  const { room } = b.packets.find((p) => p.type === "roomInfo");
  assert.equal(room.isPrivate, true);
  assert.ok(!("password" in room));
  const joins = () => b.packets.filter((p) => p.type === "joinRoom").length;
  b.send("joinRoom", { roomId: room.roomId, password: "wrong" });
  assert.equal(joins(), 1);
  b.send("joinRoom", { roomId: room.roomId, password: "test" });
  assert.equal(joins(), 2);
});

test("eight-player rooms fill all slots, reject overflow and reuse an empty slot", () => {
  const { server, connect } = setup();
  const clients = Array.from({ length: 9 }, (_, i) => {
    const client = connect();
    client.login("pilot" + i);
    return client;
  });
  clients[0].send("createRoom", { isBigRoom: true, boardSize: 1 });
  const [room] = server.roomManager.rooms.values();
  const packet = { roomId: room.roomId, password: "" };
  for (const client of clients.slice(1)) client.send("joinRoom", packet);
  assert.equal(room.boardSize, 1);
  assert.equal(room.numUsers(), 8);
  assert.equal(room.userIds[7], clients[7].packets[0].userId);
  assert.ok(!room.userIds.includes(clients[8].packets[0].userId));
  clients[5].send("leaveRoom");
  clients[8].send("joinRoom", packet);
  assert.equal(room.userIds[5], clients[8].packets[0].userId);
  assert.equal(clients[8].packets.at(-1).numUsers, 8);
});

test("failed sends and concurrent disconnects leave broadcasts intact", async () => {
  const { server, connect } = setup();
  const a = connect(), b = connect(), c = connect();
  a.login("Ada");
  b.login("Ben");
  c.login("Cam");
  a.socket.send = () => { throw new Error("peer closed"); };
  b.socket.readyState = WebSocket.CLOSING;
  b.socket.send = () => assert.fail("closing socket received data");
  c.send("lobbyMessage", { message: "still here" });
  a.socket.onerror();
  b.socket.onclose();
  await Promise.resolve();
  assert.equal(server.clients.size, 1);
  assert.equal(server.userManager.users.size, 1);
  assert.equal(c.packets.filter(p => p.type === "logout").length, 2);
  assert.equal(c.packets.find(p => p.type === "lobbyMessage").message, "still here");
});

test("an asynchronous socket error cleans up even without a close notification", async () => {
  const { server, connect } = setup();
  const a = connect();
  a.login("Ada");
  a.socket.close = () => { a.socket.readyState = WebSocket.CLOSED; };
  a.socket.onerror();
  await Promise.resolve();
  assert.equal(server.clients.size, 0);
  assert.equal(a.socket.readyState, WebSocket.CLOSED);
  const retry = connect();
  retry.login("Ada");
  assert.equal(retry.packets[0].type, "loginSuccess");
});

test("legacy clients cannot enter a round without the launch protocol", () => {
  const { connect, server } = setup();
  const client = connect();
  client.login("Ada", 1.2);
  assert.equal(client.packets[0].type, "loginFailure");
  assert.match(client.packets[0].message, /refresh/i);
  assert.equal(server.clients.size, 0);
  client.login("Ada", PROTOCOL_VERSION);
  assert.equal(client.packets[1].type, "loginSuccess");
});

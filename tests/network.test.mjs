import test from "node:test";
import assert from "node:assert/strict";
import { GameSettings } from "../GameSettings.js";
import { Network } from "../Network.js";

test("LAN and production defaults use a single endpoint slash", () => {
  const lan = new URL("http://192.168.1.157:8000/");
  const secure = new URL("https://example.org:8443/");
  assert.equal(GameSettings.socketUrl(lan), "ws://192.168.1.157:6049/client/");
  assert.equal(GameSettings.socketUrl(secure), "wss://example.org:8443/client/");
  assert.equal(GameSettings.socketUrl(lan, " ws://localhost:9000/client// "), "ws://localhost:9000/client/");
  assert.throws(() => GameSettings.socketUrl(secure, "ws://localhost:6049"));
  assert.throws(() => GameSettings.socketUrl(lan, "http://localhost:6049"));
});

test("client send failures trigger one logout and cannot close a new connection", async () => {
  let logouts = 0;
  const network = new Network({ logout() { logouts++; } });
  const socket = {
    readyState: WebSocket.CONNECTING,
    send() { throw new Error("connection lost"); },
    close() { this.readyState = WebSocket.CLOSED; },
  };
  network.socket = socket;
  assert.equal(network.sendPacket({}), false);
  await Promise.resolve();
  assert.equal(logouts, 0);
  socket.readyState = WebSocket.OPEN;
  assert.equal(network.sendPacket({}), false);
  await Promise.resolve();
  assert.equal(logouts, 1);
  assert.equal(socket.readyState, WebSocket.CLOSED);
  network.socket = { readyState: WebSocket.OPEN };
  network.connectionLost(socket);
  assert.equal(logouts, 1);
  assert.equal(network.socket.readyState, WebSocket.OPEN);
});

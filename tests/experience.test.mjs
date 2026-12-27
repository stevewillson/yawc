import test from "node:test";
import assert from "node:assert/strict";
import { Network } from "../Network.js";
import { GameNetLogic } from "../GameNetLogic.js";
import { Effects } from "../Effects.js";
import { Sprite } from "../sprites/Sprite.js";
import { Rectangle } from "../Rectangle.js";

test("login timeout, duplicate attempts, stale callbacks and suspended tabs", () => {
  const timers = new Map();
  const saved = new Map();
  const replace = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  };
  const doc = new EventTarget();
  const win = new EventTarget();
  win.location = new URL("http://localhost/");
  const sockets = [];
  class Socket {
    static OPEN = 1;
    static CLOSING = 2;
    readyState = 1;
    sent = [];
    constructor() {
      sockets.push(this);
    }
    send(data) {
      this.sent.push(JSON.parse(data).type);
    }
    close() {
      this.readyState = 3;
    }
  }
  const fire = (ms) => {
    assert.equal(timers.size, 1);
    const [[callback, delay]] = timers;
    assert.equal(delay, ms);
    timers.delete(callback);
    callback();
  };
  try {
    replace("document", doc);
    replace("window", win);
    replace("WebSocket", Socket);
    replace("setTimeout", (fn, delay) => {
      timers.set(fn, delay);
      return fn;
    });
    replace("clearTimeout", (fn) => timers.delete(fn));
    const states = [];
    const logic = new GameNetLogic({
      connection: (state) => states.push(state),
      showLogin() {},
      showLobby() {},
      loginPanel: { setStatus() {} },
    });
    logic.login("Ada");
    logic.login("Ben");
    assert.equal(sockets.length, 1);
    const stale = sockets[0].onclose;
    fire(15000);
    assert.equal(logic.network, null);
    logic.login("Ada");
    stale();
    assert.equal(logic.network.socket, sockets[1]);
    sockets[1].onmessage({
      data: JSON.stringify({
        type: "loginSuccess",
        username: "Ada",
        userId: "1",
        heartbeat: true,
      }),
    });
    assert.equal(sockets[1].sent[0], "ping");
    logic.network.pong();
    doc.hidden = true;
    fire(15000);
    assert.equal(timers.size, 0);
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    assert.equal(sockets[1].sent.at(-1), "ping");
    fire(10000);
    assert.equal(logic.network, null);
    assert.equal(logic.userId, null);
    assert.equal(timers.size, 0);
    assert.deepEqual(states, [
      "Connecting…",
      "Connection interrupted",
      "Reconnecting…",
      "Connected",
      "Connection interrupted",
    ]);
    win.dispatchEvent(new Event("pageshow"));
    assert.equal(timers.size, 0);
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("older servers do not require heartbeat support", () => {
  const network = new Network({});
  network.connected(false);
  assert.equal(network.probe, undefined);
});

test("audio limits simultaneous effects, releases voices and honors mute", () => {
  const effects = new Effects();
  const voices = [];
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  effects.master = {};
  effects.muted = false;
  effects.volume = 1;
  effects.ctx = {
    currentTime: 0,
    state: "running",
    createGain: () => ({ gain: param, connect() {}, disconnect() {} }),
    createOscillator() {
      const voice = {
        frequency: param,
        connect: (gain) => gain,
        start() {},
        stop() {},
        disconnect() {},
      };
      voices.push(voice);
      return voice;
    },
  };
  for (let i = 0; i < 10; i++) {
    effects.play("fire");
    effects.play("fire");
    effects.ctx.currentTime += 0.06;
  }
  assert.equal(voices.length, 6);
  for (const voice of voices) voice.onended();
  assert.equal(effects.active, 0);
  effects.muted = true;
  effects.play("pickup");
  assert.equal(voices.length, 6);
});

test("rectangle fast path preserves edge touches and point fallback", () => {
  const a = Object.assign(Object.create(Sprite.prototype), {
    shapeType: 0,
    shapeRect: new Rectangle(0, 0, 10, 10),
  });
  const b = Object.assign(Object.create(Sprite.prototype), {
    shapeType: 0,
    shapeRect: new Rectangle(10, 10, 1, 1),
  });
  assert.equal(a.isCollision(b), true);
  b.shapeRect.x = 11;
  assert.equal(a.isCollision(b), false);
  b.shapeRect = null;
  b.x = b.y = 5;
  assert.equal(a.isCollision(b), true);
  assert.equal(b.isCollision(a), true);
});

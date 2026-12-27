import test from "node:test";
import assert from "node:assert/strict";
import { GameNetLogic } from "../GameNetLogic.js";
import { InputController } from "../game/InputController.js";
import { doCollisions } from "../game/CollisionSystem.js";
import { WHUtil } from "../WHUtil.js";

test("profile refreshes preserve identity, order, scores and membership without a DOM", () => {
  const logic = new GameNetLogic({});
  const send = (packet) => logic.processPackets(JSON.stringify(packet));
  const users = logic.clientUserManager.users;
  for (const id of ["Ada", "Ben"]) {
    send({ type: "userInfo", user: { userId: id, username: id } });
  }
  const ada = users.get("Ada");
  const room = {
    roomId: "room",
    numSlots: 4,
    userIds: ["Ada", null, null, null],
  };
  send({ type: "roomInfo", room });
  ada.wins = 6;
  for (let i = 0; i < 2; i++) {
    send({
      type: "userInfo",
      user: { userId: "Ada", username: "Ada", rank: 7 },
    });
    send({ type: "roomInfo", room });
    send({
      type: "joinRoom",
      roomId: "room",
      userId: "Ben",
      slot: 2,
      shipType: 3,
      teamId: 0,
    });
  }
  assert.equal(users.get("Ada"), ada);
  assert.deepEqual([...users.keys()], ["Ada", "Ben"]);
  assert.deepEqual([ada.wins, ada.rank, ada.roomId, ada.slot], [
    6,
    7,
    "room",
    0,
  ]);
  assert.equal(logic.clientRoomManager.rooms.length, 1);
  assert.equal(logic.clientRoomManager.rooms[0].numUsers(), 2);
  send({ type: "leaveRoom", userId: "Ben" });
  assert.equal(users.get("Ben").slot, null);
  assert.equal(logic.clientRoomManager.rooms[0].numUsers(), 1);
});

test("input callbacks are released across repeated room visits", () => {
  const canvas = new EventTarget();
  let calls = 0;
  const count = () => calls++;
  const controls = new InputController({
    processClick: count,
    onkeydown: count,
    onkeyup: count,
    releaseControls: count,
  });
  const doc = new EventTarget();
  const win = new EventTarget();
  const fire = () => {
    canvas.dispatchEvent(new Event("mousedown"));
    doc.dispatchEvent(new Event("keydown"));
    doc.dispatchEvent(new Event("keyup"));
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("blur"));
  };
  globalThis.document = doc;
  globalThis.window = win;
  try {
    for (let visit = 1; visit <= 3; visit++) {
      controls.attach(canvas);
      fire();
      assert.equal(calls, visit * 5);
      controls.detach(canvas);
      fire();
      assert.equal(calls, visit * 5);
    }
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test("collisions visit enemies in insertion order and call friendly handlers first", () => {
  const calls = [];
  const make = (id) => ({
    id,
    isCollision: () => true,
    setCollided(other) {
      calls.push(id + other.id);
    },
  });
  doCollisions({
    badGuys: new Map([[2, make("B")], [1, make("A")]]),
    goodGuys: new Map([[2, make("y")], [1, make("x")]]),
  });
  assert.deepEqual(calls, ["yB", "By", "xB", "Bx", "yA", "Ay", "xA", "Ax"]);
});

test("small powerup icons preserve the first column and one-pixel gutters", () => {
  const calls = [];
  const ctx = { drawImage: (...args) => calls.push(args) };
  const sheet = {};
  const old = WHUtil.smallSheet;
  WHUtil.smallSheet = sheet;
  try {
    for (const type of [2, 6, 8]) WHUtil.drawSmallPowerup(ctx, type, 3, 5);
    assert.deepEqual(
      calls,
      [1, 1, 45].map((x) => [sheet, x, 1, 21, 15, 3, 5, 21, 15]),
    );
  } finally {
    WHUtil.smallSheet = old;
  }
});

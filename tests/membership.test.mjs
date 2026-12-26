import test from "node:test";
import assert from "node:assert/strict";
import { ClientRoom } from "../ClientRoom.js";
import { ClientUser } from "../ClientUser.js";
import { GameNetLogic } from "../GameNetLogic.js";

function fixture() {
  const logic = new GameNetLogic({});
  const player = new ClientUser(logic);
  player.userId = "Ada";
  logic.clientUserManager.users.set(player.userId, player);
  const room = new ClientRoom(logic.clientRoomManager, {
    roomId: "room", numSlots: 4, userIds: [null, null, null, null],
  });
  logic.clientRoomManager.rooms.push(room);
  return { logic, room, player };
}

test("room slots reject invalid indices, collisions and duplicate membership", () => {
  const { room } = fixture();
  room.addUser("Ada", 0);
  for (const slot of [0, -1, 4, 1.5, "2", null]) room.addUser("Ben", slot);
  room.addUser("Ada", 1);
  assert.deepEqual(room.userIds, ["Ada", null, null, null]);
});

test("duplicate local joins preserve scores and never restart the room", () => {
  const { logic, room, player } = fixture();
  logic.userId = "Ada";
  logic.roomId = room.roomId;
  player.joinRoom(room.roomId, 0, 2, 0);
  room.addUser(player.userId, 0);
  player.wins = 5;
  for (const slot of [0, 1]) {
    logic.processPackets(JSON.stringify({
      type: "joinRoom", userId: "Ada", roomId: room.roomId, slot, shipType: 1, teamId: 0,
    }));
  }
  assert.equal(player.wins, 5);
  assert.equal(player.shipType, 2);
  assert.equal(room.numUsers(), 1);
});

test("unassigned and unknown players tolerate duplicate departures", () => {
  const { logic, player } = fixture();
  player.joinRoom("room", 0, 1, 0);
  player.leaveRoom();
  for (const userId of ["Ada", "unknown"]) {
    logic.processPackets(JSON.stringify({ type: "leaveRoom", userId }));
  }
  assert.equal(player.slot, null);
  assert.equal(player.roomId, null);
  assert.equal(player.color, null);
});

test("bad packet envelopes and incomplete rosters cannot partially enroll a player", () => {
  const { logic, player } = fixture();
  for (const data of ["{", "null", "[]", '{"type":0}', '{"type":"userInfo"}']) {
    logic.processPackets(data);
  }
  for (const ids of [["Ada", "unknown"], ["Ada", "Ada"]]) {
    logic.processPackets(JSON.stringify({
      type: "roomInfo", room: { roomId: "extra", numSlots: 4, userIds: [...ids, null, null] },
    }));
    assert.equal(player.roomId, null);
    assert.equal(logic.clientRoomManager.rooms.length, 1);
  }
});

test("late packets and invalid joins cannot open a game or change membership", () => {
  const { logic, room, player } = fixture();
  for (const packet of [
    { type: "joinRoom" },
    { type: "joinRoom", userId: "Ada", roomId: "room", slot: 1, shipType: 8, teamId: 0 },
    { type: "joinRoom", userId: "Ada", roomId: "room", slot: 2, shipType: 1, teamId: 1 },
    { type: "startGame", roomId: "old" },
    { type: "userState", slot: 0, userId: "unknown" },
    { type: "roomStatusChange", roomId: "room", status: "old" },
    { type: "roomStatusChange", roomId: "room", status: "playing" },
  ]) logic.processPackets(JSON.stringify(packet));
  assert.equal(player.roomId, null);
  assert.equal(room.numUsers(), 0);
  assert.equal(room.status, "idle");
});

test("only the current room's first start notification can initialize the round", () => {
  const { logic, room } = fixture();
  logic.roomId = room.roomId;
  let starts = 0;
  logic.gamePanel.roomPanel = { game: {
    room, mode: "waiting",
    handleGamePacket() { starts++; this.mode = "playing"; },
  } };
  const start = roomId => logic.processPackets(JSON.stringify({ type: "startGame", roomId }));
  start(room.roomId);
  assert.equal(starts, 0);
  room.status = "playing";
  start("other");
  start(room.roomId);
  start(room.roomId);
  assert.equal(starts, 1);
});

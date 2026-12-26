import { RoomStatus } from "./RoomStatus.js";
import { isShipType } from "./ShipType.js";
import { ClientRoom } from "./ClientRoom.js";

// New listings can arrive in any live phase. Subsequent broadcasts must follow
// the server's round transitions, including cancellation during the countdown.
const transitions = new Map([
  [RoomStatus.IDLE, [RoomStatus.COUNTDOWN]],
  [RoomStatus.COUNTDOWN, [RoomStatus.IDLE, RoomStatus.PLAYING]],
  [RoomStatus.PLAYING, [RoomStatus.GAMEOVER]],
  [RoomStatus.GAMEOVER, [RoomStatus.IDLE]],
]);

export class ClientRoomManager {
  gameNetLogic;
  rooms;

  static TEAM_COLORS = ["white", "rgb(232, 224, 0)", "rgb(87, 83, 255)"];
  static TEAM_BG_COLORS = ["black", "black", "white"];
  static TEAM_NAMES = ["", "Gold Team", "Blue Team"];

  constructor(gameNetLogic) {
    this.gameNetLogic = gameNetLogic;
    // change to a array
    // so that we have consistent indices
    this.rooms = [];
  }

  addRoom(roomPacket) {
    if (!roomPacket) return;
    const { roomId, userIds, numSlots } = roomPacket;
    if (typeof roomId !== "string" || !roomId || this.getRoomById(roomId) ||
        !transitions.has(roomPacket.status ?? RoomStatus.IDLE) ||
        ![4, 8].includes(numSlots) || !Array.isArray(userIds) || userIds.length !== numSlots) return;

    // Reject inconsistent snapshots before ClientRoom initializes the first player.
    const users = this.gameNetLogic.clientUserManager.users;
    const members = userIds.filter(id => id !== null);
    if (roomPacket.teams !== undefined && (!Array.isArray(roomPacket.teams) ||
        roomPacket.teams.length !== numSlots ||
        roomPacket.teams.some(team => ![0, 1, 2].includes(team)))) return;
    if (new Set(members).size !== members.length ||
        members.some(id => !users.has(id) || users.get(id).roomId != null)) return;

    const room = new ClientRoom(this, roomPacket);
    this.rooms.push(room);
    document.getElementById("roomListPanelDiv").appendChild(room.toHtml());
    for (const id of members) {
      document.getElementById(id).cells[2].textContent = String(this.rooms.length - 1);
    }
    return room;
  }

  removeRoom(targetRoomId) {
    const index = this.roomIndex(targetRoomId);
    if (index < 0) return;
    this.rooms.splice(index, 1);
    // Display numbers follow the lobby order. Network IDs stay unchanged.
    for (let i = index; i < this.rooms.length; i++) {
      const room = this.rooms[i];
      room.setRoomIndex(i);
      for (const id of room.userIds) {
        if (id == null) continue;
        const cell = document.getElementById(id)?.cells[2];
        if (cell) cell.textContent = String(i);
      }
    }
  }

  getRoomById(roomId) {
    for (const room of this.rooms) {
      if (room.roomId === roomId) return room;
    }
    return null;
  }

  setRoomStatus(roomId, status, countdown) {
    const room = this.getRoomById(roomId);
    if (!room) return false;
    if (status !== RoomStatus.DELETE && status !== room.status &&
        !transitions.get(room.status)?.includes(status)) return false;
    room.setStatus(status, countdown);
    return true;
  }

  roomIndex(roomId) {
    return this.rooms.findIndex(room => room.roomId === roomId);
  }

  addUserToRoom(roomId, userId, slot, shipType, teamId) {
    const room = this.getRoomById(roomId);
    const user = this.gameNetLogic.clientUserManager.users.get(userId);
    if (!room || room.status !== RoomStatus.IDLE || !user || user.roomId != null ||
        !isShipType(shipType) || (room.isTeamRoom ? ![1, 2].includes(teamId) : teamId !== 0) ||
        !room.addUser(userId, slot)) return false;

    this.gameNetLogic.clientUserManager.addUserToRoom(roomId, userId, slot, shipType, teamId);
    const cell = document.getElementById(`${roomId}-slot${slot}`);
    cell.textContent = user.username;
    cell.style.backgroundColor = "#FFFF00";
    return true;
  }

  // call this from the gameNetLogic
  removeUserFromRoom(userId) {
    // get the room the user is currently in
    const user = this.gameNetLogic.clientUserManager.users.get(userId);
    if (user?.roomId == null) return;
    const room = this.getRoomById(user.roomId);
    if (room?.getUserId(user.slot) !== userId) return;

    // also set the html of the room?
    const roomSlotElement = document.getElementById(
      `${user.roomId}-slot${user.slot}`,
    );
    roomSlotElement.innerHTML = "Open Slot";
    // remove the background color from the element
    // when a user leaves
    roomSlotElement.style.backgroundColor = "";

    room.removeUser(userId);
    this.gameNetLogic.clientUserManager.removeUserFromRoom(userId);

    // check if there are any other usres in the room
    // if not, then remove the room
    if (room.numUsers() < 1) {
      room.shouldRemove = true;
      // remove from the display
      document.getElementById(room.roomId).remove();
    }
  }
}

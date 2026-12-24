import { ClientRoom } from "./ClientRoom.js";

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
    // create a new room
    // check if the room already exists by roomId
    if (this.roomIndex(roomPacket.roomId) == -1) {
      // the room is not found
      // just use a room object to create a new room, we received one from the server
      let clientRoom = new ClientRoom(this, roomPacket);

      // add the room to the sorted order,
      // how should rooms be sorted?
      this.rooms.push(clientRoom);
      // this.addSortedElement(newRoom);

      // add the room to the RoomListPanel as well
      // TODO
      let roomListPanelDiv = document.getElementById("roomListPanelDiv");
      roomListPanelDiv.appendChild(clientRoom.toHtml());

      // go through the userlist and add the user's to the room
      for (let i = 0; i < roomPacket.userIds.length; i++) {
        const user = this.gameNetLogic.clientUserManager.users.get(
          roomPacket.userIds[i],
        );
        if (user != undefined && user != null) {
          this.addUserToRoom(
            roomPacket.roomId,
            user.userId,
            i,
            user.shipType,
            user.teamId,
          );
        }
      }

      return clientRoom;
    }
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
    for (let i = 0; i < this.rooms.length; i++) {
      if (this.rooms[i].roomId == roomId) {
        return this.rooms[i];
      }
    }
    return null;
  }

  // set when the room status is changing
  // to playing, countdown ...
  setRoomStatus(roomId, status, countdown) {
    // TODO - what status are we setting
    const room = this.getRoomById(roomId);
    if (room != null) {
      room.setStatus(status, countdown);
    }
  }

  roomIndex(roomId) {
    for (let i = 0; i < this.rooms.length; i++) {
      if (this.rooms[i].roomId == roomId) {
        return i;
      }
    }
    return -1;
  }

  getRoomById(roomId) {
    let room = null;
    for (let i = 0; i < this.rooms.length; i++) {
      if (this.rooms[i].roomId == roomId) {
        room = this.rooms[i];
      }
    }
    return room;
  }

  addUserToRoom(roomId, userId, slot, shipType, teamId) {
    // get the room by roomId
    const room = this.getRoomById(roomId);
    if (room != null) {
      room.addUser(userId, slot);

      // update the roomId for the user here?
      const user = this.gameNetLogic.clientUserManager.users.get(userId);

      // update the room slot element
      const roomSlotElement = document.getElementById(`${roomId}-slot${slot}`);
      roomSlotElement.textContent = user.username;
      roomSlotElement.style.backgroundColor = "#FFFF00";

      const row = document.getElementById(userId);
      row.cells[2].textContent = String(this.roomIndex(roomId));
    }
  }

  // call this from the gameNetLogic
  removeUserFromRoom(userId) {
    // get the room the user is currently in
    const user = this.gameNetLogic.clientUserManager.users.get(userId);
    // the user's roomId is null at this time, why?
    const room = this.getRoomById(user.roomId);

    // also set the html of the room?
    const roomSlotElement = document.getElementById(
      `${user.roomId}-slot${user.slot}`,
    );
    roomSlotElement.innerHTML = "Open Slot";
    // remove the background color from the element
    // when a user leaves
    roomSlotElement.style.backgroundColor = "";

    room.removeUser(userId);

    // check if there are any other usres in the room
    // if not, then remove the room
    if (room.numUsers() < 1) {
      room.shouldRemove = true;
      // remove from the display
      document.getElementById(room.roomId).remove();
    }
  }
}

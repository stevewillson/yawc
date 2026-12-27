export class ClientRoom {
  constructor(clientRoomManager, roomPacket) {
    this.clientRoomManager = clientRoomManager;
    this.clientUserManager = clientRoomManager.gameNetLogic.clientUserManager;
    this.userIds = roomPacket.userIds.slice();
    this.roomId = roomPacket.roomId;
    this.numSlots = roomPacket.numSlots;

    this.isPrivate = roomPacket.isPrivate;
    this.isRanked = roomPacket.isRanked;
    this.isTeamRoom = roomPacket.isTeamRoom;
    this.isBigRoom = roomPacket.isBigRoom;
    this.allShipsAllowed = roomPacket.allShipsAllowed;
    this.allPowerupsAllowed = roomPacket.allPowerupsAllowed;
    this.isBalancedRoom = roomPacket.isBalancedRoom;

    this.boardSize = roomPacket.boardSize;
    this.countdown = undefined;

    // The manager validates the entire snapshot before changing any membership.
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] != null) {
        const user = this.clientUserManager.users.get(roomPacket.userIds[i]);
        user.joinRoom(this.roomId, i, 1, roomPacket.teams?.[i] ?? 0);
        user.wins = roomPacket.wins?.[i] ?? 0;
        user.kills = roomPacket.kills?.[i] ?? 0;
      }
    }

    this.status = roomPacket.status ?? "idle";
  }

  addUser(userId, slot) {
    if (!userId || !Number.isInteger(slot) || slot < 0 || slot >= this.userIds.length ||
        this.userIds[slot] != null || this.userIds.includes(userId)) return false;
    this.userIds[slot] = userId;
    return true;
  }

  // remove the user from the room
  removeUser(userId) {
    for (let i = 0; i < this.userIds.length; i++) {
      if (userId != null && this.userIds[i] === userId) {
        this.userIds[i] = null;
        return i;
      }
    }
  }

  getUserId(slot) {
    return this.userIds[slot];
  }

  getUser(slot) {
    const id = this.getUserId(slot);
    if (!id) return "COMPUTER";
    if (id === this.clientRoomManager.gameNetLogic.userId) return "YOU";
    return this.clientUserManager.users.get(id)?.username ?? "COMPUTER";
  }

  setStatus(status, countdown = this.countdown) {
    if (this.countdown != countdown) {
      this.countdown = countdown;
    }
    if (this.status != status) {
      this.status = status;
    }
  }

  numUsers() {
    let count = 0;
    for (let i = 0; i < this.userIds.length; i++) {
      // use 'null' for an empty userId slot
      if (this.userIds[i] != null) {
        count++;
      }
    }
    return count;
  }
}

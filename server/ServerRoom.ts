import { RoomStatus, type RoomStatusValue } from "./RoomStatus.ts";

export class ServerRoom {
  roomId: string;
  isRanked;
  isBigRoom;
  allShipsAllowed;
  allPowerupsAllowed;
  isTeamRoom;
  isBalancedRoom;
  isPrivate;
  boardSize;
  status: RoomStatusValue;
  password;
  wins: number[];
  kills: number[];
  userIds: (string | null)[];
  numSlots;
  winnerSlot = -1;

  constructor(
    isRanked: boolean,
    password: string,
    isBigRoom: boolean,
    allShipsAllowed: boolean,
    allPowerupsAllowed: boolean,
    isTeamRoom: boolean,
    boardSize: number,
    isBalancedRoom: boolean,
  ) {
    this.isRanked = isRanked;
    this.password = password;
    this.isBigRoom = isBigRoom;
    this.allShipsAllowed = allShipsAllowed;
    this.allPowerupsAllowed = allPowerupsAllowed;
    this.isTeamRoom = isTeamRoom;
    this.boardSize = boardSize;
    this.isBalancedRoom = isBalancedRoom;
    this.isPrivate = false;
    this.status = RoomStatus.IDLE;
    this.roomId = crypto.randomUUID();

    this.numSlots = isBigRoom ? 8 : 4;
    // store users by userid
    this.userIds = [];
    this.wins = [];
    this.kills = Array(this.numSlots).fill(0);

    // initialize the slot to be "Open Slot"
    // initialize wins to be all 0's
    for (let i = 0; i < this.numSlots; i++) {
      this.userIds.push(null);
      this.wins.push(0);
    }

    if (password.length > 0) {
      this.isPrivate = true;
    }
  }

  addUser(userId: string) {
    if (!userId || this.userIds.includes(userId) || this.status !== RoomStatus.IDLE) return -1;
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] == null) {
        this.userIds[i] = userId;
        this.wins[i] = 0;
        this.kills[i] = 0;
        return i;
      }
    }
    return -1;
  }

  removeUser(userId: string) {
    // get the user by the userId
    for (let i = 0; i < this.numSlots; i++) {
      if (this.userIds[i] == userId) {
        this.userIds[i] = null;
        this.wins[i] = 0;
        this.kills[i] = 0;
      }
    }
  }

  isFull() {
    // check the table for an open slot
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] == null) {
        return false;
      }
    }
    return true;
  }

  winCountOf(slot: number) {
    return this.wins[slot];
  }

  numUsers() {
    let count = 0;
    for (let i = 0; i < this.numSlots; i++) {
      if (this.userIds[i] != null) {
        count++;
      }
    }
    return count;
  }
}

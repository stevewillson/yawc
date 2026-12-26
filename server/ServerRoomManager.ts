import type { Server } from "./Server.ts";
import { Team } from "./Team.ts";
import { RoomStatus } from "./RoomStatus.ts";
import type { ServerUser } from "./ServerUser.ts";
import type { ServerRoom } from "./ServerRoom.ts";

export class ServerRoomManager {
  static TABLE_COUNTDOWN = 1;
  server;
  rooms = new Map<string, ServerRoom>();
  userManager;

  constructor(server: Server) {
    this.server = server;
    this.userManager = server.userManager;
  }

  // should also be responsible for adding and removing
  // users from rooms

  addUserToRoom(roomId: string, userId: string) {
    // add the user to the room in the first open slot
    const user = this.userManager.users.get(userId);
    const room = this.rooms.get(roomId);

    if (
      !user || !room || room.isFull() || room.status !== RoomStatus.IDLE ||
      user.roomId != null
    ) {
      // ERROR, can't add the user to the room because there
      // are no empty slots
      return -1;
    }
    // add the user to the room
    // set the user information
    const slot = room.addUser(userId);
    if (slot < 0) return -1;
    user.slot = slot;
    user.roomId = roomId;
    // default to GOLDTEAM
    user.teamId = room.isTeamRoom ? Team.GOLDTEAM : Team.NOTEAM;

    // select the default ship type when joining a room,
    // allow the user to change
    user.shipType = 1;

    return slot;
  }

  removeUserFromRoom(roomId: string, userId: string) {
    // get the user by the userId
    const user = this.userManager.users.get(userId);
    // get the room by the room Id
    const room = this.rooms.get(roomId);
    if (!room || !user || user.roomId !== roomId || user.slot == null ||
        room.userIds[user.slot] !== userId) return false;
    room.removeUser(userId);

    user.roomId = null;
    user.slot = null;
    user.shipType = 1;
    user.teamId = Team.NOTEAM;
    user.isAlive = false;
    user.resetInventory();
    return true;
  }

  addRoom(room: ServerRoom) {
    this.rooms.set(room.roomId, room);
  }

  removeRoom(roomId: string) {
    // remove the room with id from the rooms Map
    this.rooms.delete(roomId);
  }

  players(room: ServerRoom) {
    return room.userIds
      .filter((id): id is string => id !== null)
      .map((id) => this.userManager.users.get(id)).filter((user) =>
        user !== undefined
      );
  }

  canStart(room: ServerRoom): boolean {
    if (room.numUsers() < 2) return false;
    if (!room.isTeamRoom) return true;

    const players = this.players(room);
    const gold = players.filter((user) => user.teamId === Team.GOLDTEAM).length;
    const blue = players.filter((user) => user.teamId === Team.BLUETEAM).length;
    return gold > 0 && blue > 0 && (!room.isBalancedRoom || gold === blue);
  }

  // An invalid report still eliminates the victim. Validate before indexing the roster.
  // A defeated opponent may have live projectiles, so do not require a living killer.
  creditKill(room: ServerRoom, victim: ServerUser, slot: unknown): number | null {
    if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot >= room.numSlots) {
      return null;
    }
    const id = room.userIds[slot];
    const killer = id == null ? null : this.userManager.users.get(id);
    if (!killer || killer === victim || killer.roomId !== room.roomId || killer.slot !== slot ||
        (room.isTeamRoom && killer.teamId === victim.teamId)) return null;
    room.kills[slot]++;
    return slot;
  }

  checkGameEnd(room: ServerRoom) {
    if (room.status !== RoomStatus.PLAYING) return;
    const players = this.players(room);
    const survivors = players.filter((user) => user.isAlive);
    const sides = new Set(
      survivors.map((user) => room.isTeamRoom ? user.teamId : user.slot),
    );
    if (sides.size > 1) return;

    room.status = RoomStatus.GAMEOVER;
    // In team games the result identifies the winning team, including
    // teammates eliminated earlier in the round.
    room.winnerSlot = sides.values().next().value ?? -1;
    for (const user of players) {
      const side = room.isTeamRoom ? user.teamId : user.slot;
      if (user.slot != null && side === room.winnerSlot) room.wins[user.slot]++;
    }
    this.server.broadcastGameEnd(room.roomId);
    this.server.broadcastRoomStatusChange(room.roomId, room.status, -1);
    return this.endGameTransition(room);
  }

  async startGameTransition(roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== RoomStatus.IDLE || !this.canStart(room)) {
      return;
    }

    room.status = RoomStatus.COUNTDOWN;
    for (let count = ServerRoomManager.TABLE_COUNTDOWN; count > 0; count--) {
      this.server.broadcastRoomStatusChange(roomId, room.status, count);
      await this.sleep(1000);
      if (
        this.rooms.get(roomId) !== room || room.status !== RoomStatus.COUNTDOWN
      ) return;
      if (!this.canStart(room)) {
        room.status = RoomStatus.IDLE;
        this.server.broadcastRoomStatusChange(roomId, room.status, null);
        return;
      }
    }

    room.status = RoomStatus.PLAYING;
    room.winnerSlot = -1;
    for (const user of this.players(room)) {
      user.isAlive = true;
      user.resetInventory();
    }
    this.server.broadcastRoomStatusChange(roomId, room.status, null);
    this.server.broadcastGameStart(roomId);
  }

  async endGameTransition(room: ServerRoom) {
    await this.sleep(3000);
    if (
      this.rooms.get(room.roomId) !== room ||
      room.status !== RoomStatus.GAMEOVER
    ) return;
    room.status = RoomStatus.IDLE;
    this.server.broadcastRoomStatusChange(room.roomId, room.status, null);
  }

  sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}

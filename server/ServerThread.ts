import { MAX_PASSWORD, MAX_USERNAME, messageText, parsePacket, PROTOCOL_VERSION } from "../Protocol.js";
import { isShipType } from "../ShipType.js";
import type { Server } from "./Server.ts";
import { RoomStatus, type RoomStatusValue } from "./RoomStatus.ts";
import { ServerUser } from "./ServerUser.ts";
import { ServerRoom } from "./ServerRoom.ts";
import { Team } from "./Team.ts";

const PACKETS_PER_SECOND = 240;
const BURST_CAPACITY = 2 * PACKETS_PER_SECOND;

export class ServerThread {
  server;
  user: ServerUser | null;
  closed = false;
  private disconnectPending = false;
  // Allow catch-up bursts, then sustain four packets per simulation tick.
  private budget = BURST_CAPACITY;
  private lastPacket = performance.now();
  socket;
  clientId;

  constructor(server: Server, socket: WebSocket) {
    this.server = server;
    this.socket = socket;
    this.clientId = crypto.randomUUID();
    this.user = null;
    socket.onopen = () => {
      console.log(`WebSocket Connection Opened`);
    };
    socket.onmessage = (e) => this.processPackets(e.data);
    socket.onclose = () => this.handleUserDisconnect();
    socket.onerror = () => this.scheduleDisconnect();
  }

  private scheduleDisconnect() {
    if (this.closed || this.disconnectPending) return;
    this.disconnectPending = true;
    // Finish the current broadcast before room cleanup triggers more sends.
    queueMicrotask(() => {
      if (this.closed) return;
      this.handleUserDisconnect();
      if (this.socket.readyState < WebSocket.CLOSING) this.socket.close();
    });
  }

  private sendPacket(packet: object) {
    if (this.closed || this.disconnectPending) return;
    if (this.socket.readyState !== WebSocket.OPEN) {
      if (this.socket.readyState >= WebSocket.CLOSING) this.scheduleDisconnect();
      return;
    }
    const data = JSON.stringify(packet);
    try {
      this.socket.send(data);
    } catch {
      // The peer can disappear between the readyState check and send.
      this.scheduleDisconnect();
    }
  }

  receiveLogin(packet: { username: string; clientVersion: number }) {
    if (this.user || this.closed) return;
    const username = typeof packet.username === "string"
      ? packet.username.trim()
      : "";
    if (!username) return this.sendLoginFailed("Enter a username");
    if (username.length > MAX_USERNAME) return this.sendLoginFailed("Username too long");
    if (packet.clientVersion !== PROTOCOL_VERSION) {
      return this.sendLoginFailed("Incompatible game version. Refresh the page or update the client and server together.");
    }
    if (this.server.userManager.usernameTaken(username)) {
      return this.sendLoginFailed("Username already taken");
    }

    this.user = new ServerUser(this.clientId, username);
    this.server.userManager.addUser(this.user);
    this.server.clients.set(this.clientId, this);
    this.sendLoginSucceed();
    this.server.broadcastUser(this.user.userId);
  }

  handleUserDisconnect() {
    if (this.closed) return;
    this.closed = true;
    this.server.clients.delete(this.clientId);
    if (!this.user) return;
    if (this.user.roomId != null) this.receiveLeaveRoom();
    this.server.userManager.removeUser(this.user);
    this.server.broadcastUserLogout(this.user.userId);
    this.user = null;
  }

  private allowedAttack(type: unknown, room: ServerRoom): type is number {
    return typeof type === "number" && Number.isInteger(type) &&
      type >= 6 && type <= (room.allPowerupsAllowed ? 19 : 16);
  }

  receiveUserState(
    packet: { healthPercent: number; powerups?: unknown[]; numPowerups?: number; shipType: number },
  ) {
    if (this.user?.roomId == null || this.user.slot == null) return;
    const { healthPercent, shipType, powerups = [] } = packet;
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    if (!room || !isShipType(shipType) || !Number.isFinite(healthPercent) ||
        healthPercent < 0 || healthPercent > 100 ||
        !Array.isArray(powerups) || powerups.length > 5) return;
    const items = powerups.filter(item => item !== null);
    if (items.some((item, i) => item !== powerups[i]) ||
        !items.every(item => this.allowedAttack(item, room)) ||
        (packet.numPowerups !== undefined && packet.numPowerups !== items.length)) return;
    if (room.status === RoomStatus.PLAYING) {
      if (!this.user.isAlive || shipType !== this.user.shipType ||
          !this.user.updateInventory(items)) return;
    } else if (items.length || healthPercent !== 100) {
      return;
    }
    this.user.shipType = shipType;

    this.server.broadcastUserState(
      this.user.roomId,
      this.user.userId,
      this.user.slot,
      healthPercent,
      powerups,
      shipType,
    );
  }

  receiveUserDestroyed(packet: { killedBy?: number | null }) {
    if (this.user?.roomId == null || this.user.slot == null) return;

    const room = this.server.roomManager.rooms.get(this.user.roomId);

    if (!room || room.status !== RoomStatus.PLAYING || !this.user.isAlive) {
      return;
    }
    this.user.isAlive = false;
    const killedBy = this.server.roomManager.creditKill(room, this.user, packet.killedBy);
    this.server.broadcastUserDestroyed(room.roomId, this.user.userId, killedBy);
    return this.server.roomManager.checkGameEnd(room);
  }

  receiveUserEvent(packet: { eventString: string }) {
    if (this.user?.roomId == null || this.user.slot == null) return;
    if (!this.user.isAlive ||
        this.server.roomManager.rooms.get(this.user.roomId)?.status !== RoomStatus.PLAYING) return;
    const eventString = messageText(packet.eventString);
    if (eventString) this.server.broadcastUserEvent(this.user.roomId, eventString);
  }

  receiveChangeTeam(packet: { teamId: number }) {
    if (this.user?.roomId == null || this.user.slot == null) return;
    const teamId = packet.teamId;
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    if (!room?.isTeamRoom || room.status !== RoomStatus.IDLE) return;
    if (teamId !== Team.GOLDTEAM && teamId !== Team.BLUETEAM) return;
    this.user.teamId = teamId;
    this.server.broadcastTeamChange(this.user.roomId, this.user.slot, teamId);
  }

  receivePowerup(
    packet: { powerupType: number; toUserId: string; upgradeLevel?: number; shotId?: number },
  ) {
    if (this.user?.roomId == null || this.user.slot == null) return;
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    const target = this.server.userManager.users.get(packet.toUserId);
    if (!room || room.status !== RoomStatus.PLAYING || !this.user.isAlive ||
        !target?.isAlive || target === this.user || target.roomId !== room.roomId ||
        (room.isTeamRoom && target.teamId === this.user.teamId)) return;
    // Types 0–5 are local pickups. Only offensive effects travel through portals.
    const powerupType = packet.powerupType;
    if (!this.allowedAttack(powerupType, room) ||
        !this.user.consumeAttack(powerupType, packet.shotId)) return;
    const toUserId = packet.toUserId;
    // Only Ghost Pud uses the upgrade as an additional enemy count.
    // Redirected Ghost Puds always use the single-upgrade variant.
    const level = packet.shotId === undefined ? 1 : packet.upgradeLevel ?? 0;
    const upgradeLevel = powerupType === 18 && Number.isInteger(level) &&
        level >= 0 && level <= 2
      ? level
      : 0;
    target.receiveAttack(powerupType, upgradeLevel);
    this.server.broadcastPowerup(
      this.user.roomId,
      powerupType,
      this.user.userId,
      toUserId,
      upgradeLevel,
    );
  }

  receiveCreateRoom(
    packet: {
      isRanked: boolean;
      hasPassword: boolean;
      password: string;
      isBigRoom: boolean;
      allShips: boolean;
      allPowerups: boolean;
      isTeamRoom: boolean;
      boardSize: number;
      isBalancedRoom: boolean;
    },
  ) {
    if (!this.user || this.user.roomId != null) return;
    const flags = [packet.isRanked, packet.hasPassword, packet.isBigRoom, packet.allShips,
      packet.allPowerups, packet.isTeamRoom, packet.isBalancedRoom];
    if (flags.some(flag => flag !== undefined && typeof flag !== "boolean")) return;
    const { password = "", boardSize = 3 } = packet;
    if (typeof password !== "string" || password.length > MAX_PASSWORD ||
        Boolean(packet.hasPassword) !== (password.length > 0) ||
        ![1, 2, 3].includes(boardSize) || (packet.isBalancedRoom && !packet.isTeamRoom)) return;

    const room = new ServerRoom(
      packet.isRanked ?? false, password, packet.isBigRoom ?? false,
      packet.allShips ?? false, packet.allPowerups ?? false,
      packet.isTeamRoom ?? false, boardSize, packet.isBalancedRoom ?? false,
    );
    this.server.roomManager.addRoom(room);
    this.placeUser(room, this.user, true);
  }

  receiveJoinRoom(packet: { roomId: string; password: string }) {
    if (!this.user || this.user.roomId != null) return;
    const room = this.server.roomManager.rooms.get(packet.roomId);
    if (!room || room.isFull() || room.status !== RoomStatus.IDLE) return;
    const { password = "" } = packet;
    if (typeof password !== "string" || password.length > MAX_PASSWORD ||
        (room.isPrivate && password !== room.password)) return this.sendIncorrectRoomPassword();
    this.placeUser(room, this.user, false);
  }

  private placeUser(room: ServerRoom, user: ServerUser, creating: boolean) {
    const slot = this.server.roomManager.addUserToRoom(room.roomId, user.userId);
    // Publish only after both sides of the membership have been updated.
    if (slot < 0) {
      if (creating) this.server.roomManager.removeRoom(room.roomId);
      return;
    }
    if (creating) this.server.broadcastRoom(room.roomId);
    this.server.broadcastJoinRoom(room.roomId, user.userId, slot, user.shipType, user.teamId);
    if (!creating) this.sendRoomWins(room);
  }

  // received a packet from the client to leave a room
  receiveLeaveRoom() {
    if (this.user?.roomId == null || this.user.slot == null) return;
    // get the room from the user's Id
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    if (!room) return;
    if (!this.server.roomManager.removeUserFromRoom(room.roomId, this.user.userId)) return;
    this.server.broadcastLeaveRoom(this.user.userId);
    if (room.numUsers() <= 0) {
      this.server.broadcastRoomStatusChange(room.roomId, RoomStatus.DELETE, -1);
      this.server.roomManager.removeRoom(room.roomId);
      return;
    }
    return this.server.roomManager.checkGameEnd(room);
  }

  receiveLobbyMessage(packet: { message: string }) {
    if (!this.user) return;
    let message = packet.message;
    this.server.broadcastLobbyMessage(this.user.userId, message);
  }

  receiveRoomMessage(packet: { message: string }) {
    if (this.user?.roomId == null || this.user.slot == null) return;
    let message = packet.message;
    if (this.user.roomId != null) {
      this.server.broadcastRoomMessage(
        this.user.roomId,
        this.user.userId,
        message,
      );
    }
  }

  receivePrivateMessage(packet: { message: string; toUserId: string }) {
    if (!this.user) return;
    let message = packet.message;
    const toUserId = packet.toUserId;
    if (!this.server.userManager.users.has(toUserId)) return;

    this.server.sendPrivateMessage(
      this.user.userId,
      toUserId,
      message,
    );
  }

  // client sent the 'startGame' packet from the room
  receiveStartGame(packet: { roomId: string }) {
    if (!this.user?.roomId || this.user.roomId !== packet.roomId) return;
    return this.server.roomManager.startGameTransition(packet.roomId);
  }

  sendLobbyMessage(fromUserId: string, message: string) {
    // 	byte opcode = isForLobby ? (byte)5 : (byte)18;
    const packet = {
      type: "lobbyMessage",
      fromUserId,
      message,
    };
    this.sendPacket(packet);
  }

  sendRoomMessage(fromUserId: string, message: string) {
    // 	byte opcode = isForLobby ? (byte)5 : (byte)18;
    const packet = {
      type: "roomMessage",
      fromUserId,
      message,
    };
    this.sendPacket(packet);
  }

  sendPrivateMessage(fromUserId: string, toUserId: string, message: string) {
    // 	byte opcode = 6;
    const packet = {
      type: "privateMessage",
      fromUserId,
      toUserId,
      message,
    };
    this.sendPacket(packet);
  }

  sendRoomStatusChange(
    roomId: string,
    status: RoomStatusValue,
    countdown: number | null,
  ) {
    this.sendPacket({ type: "roomStatusChange", roomId, status, countdown });
  }

  sendTeamChange(slot: number, teamId: number) {
    // 	byte opcode = 80;
    // 	byte opcode2 = 121;
    const packet = {
      type: "teamChange",
      slot,
      teamId,
    };
    this.sendPacket(packet);
  }

  sendLoginSucceed() {
    if (!this.user) return;
    const packet = {
      type: "loginSuccess",
      userId: this.user.userId,
      username: this.user.username,
    };
    this.sendPacket(packet);
  }

  sendLoginFailed(errorMsg: string) {
    const packet = {
      type: "loginFailure",
      message: errorMsg,
    };
    this.sendPacket(packet);
  }

  sendUserInfo(user: ServerUser) {
    // byte opcode = 13;
    const packet = {
      type: "userInfo",
      user,
    };
    this.sendPacket(packet);
  }

  sendUsersInfo() {
    // Send current user list to client
    this.server.userManager.users.forEach((user) => {
      this.sendUserInfo(user);
    });
  }

  teamSlots(room: ServerRoom) {
    return room.userIds.map((id) =>
      id == null
        ? Team.NOTEAM
        : this.server.userManager.users.get(id)?.teamId ?? Team.NOTEAM
    );
  }

  sendRoom(room: ServerRoom) {
    const { password: _password, ...details } = room;
    this.sendPacket({
      type: "roomInfo",
      room: { ...details, teams: this.teamSlots(room) },
    });
  }

  // send the current list of rooms
  sendRooms() {
    this.server.roomManager.rooms.forEach((room) => {
      // if (room != null) {
      this.sendRoom(room);
      // }
    });
  }

  sendUserLogout(userId: string) {
    // 	byte opcode = 14;
    const packet = {
      type: "logout",
      userId,
    };
    this.sendPacket(packet);
  }

  sendGameStart(roomId: string) {
    // 	byte opcode = 80;
    // 	byte opcode2 = 100;

    const room = this.server.roomManager.rooms.get(roomId);
    if (!room) return;
    const packet = {
      type: "startGame",
      shipTypes: room.userIds.map(id =>
        id == null ? null : this.server.userManager.users.get(id)?.shipType ?? null
      ),
      teams: this.teamSlots(room),
      roomId,
    };
    this.sendPacket(packet);
  }

  sendJoinRoom(
    roomId: string,
    userId: string,
    slot: number,
    shipType: number,
    teamId: number,
  ) {
    const packet = {
      type: "joinRoom",
      roomId,
      userId,
      slot,
      shipType,
      teamId,
    };
    this.sendPacket(packet);
  }

  sendIncorrectRoomPassword() {
    // 	byte opcode = 103;
    const packet = {
      type: "incorrectRoomPassword",
    };
    this.sendPacket(packet);
  }

  sendLeaveRoom(userId: string) {
    // 	byte opcode = 65;
    const packet = {
      type: "leaveRoom",
      userId,
    };
    this.sendPacket(packet);
  }

  sendRoomWins(room: ServerRoom) {
    // Lobby clients miss room-only team and ship changes until they join.
    const roomUsers = room.userIds.flatMap((id, slot) => {
      const player = id == null ? null : this.server.userManager.users.get(id);
      return !player ? [] : [{
        slot,
        teamId: player.teamId,
        shipType: player.shipType,
        winCount: room.wins[slot],
        killCount: room.kills[slot],
      }];
    });
    this.sendPacket({
      type: "roomWins",
      roomId: room.roomId,
      numUsers: room.numUsers(),
      roomUsers,
    });
  }

  sendPowerup(
    powerupType: number,
    fromUserId: string,
    toUserId: string,
    b2: number,
  ) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 107;
    // send the powerup to the client
    const packet = {
      type: "receivePowerup",
      powerupType: powerupType,
      fromUserId,
      toUserId,
      b2: b2,
    };
    this.sendPacket(packet);
  }

  sendUserState(
    userId: string,
    slot: number,
    healthPercent: number,
    powerups: unknown[],
    shipType: number,
  ) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 106;

    // count the entries in the powerups that are not null
    let numPowerups = 0;
    for (let i = 0; i < powerups.length; i++) {
      if (powerups[i] != null) {
        numPowerups++;
      }
    }
    const packet = {
      type: "userState",
      userId,
      slot,
      healthPercent,
      numPowerups,
      powerups,
      shipType,
    };
    this.sendPacket(packet);
  }

  sendUserEvent(eventString: string) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 109;
    const packet = {
      type: "userEvent",
      eventString,
    };
    this.sendPacket(packet);
  }

  sendUserDestroyed(
    destroyedUserId: string,
    killerSlot: number | null,
    killCount: number,
  ) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 110;
    const packet = {
      type: "userDestroyed",
      destroyedUserId,
      killerSlot,
      killCount,
    };
    this.sendPacket(packet);
  }

  sendGameEnd(room: ServerRoom) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = room.isTeamRoom() ? (byte)112 : (byte)111;
    const packet = {
      type: "gameEnd",
      isTeamRoom: room.isTeamRoom,
      winnerSlot: room.winnerSlot,
      wins: room.wins,
      kills: room.kills,
    };
    this.sendPacket(packet);
  }

  processPackets(packet: unknown) {
    if (this.closed || this.disconnectPending) return;
    const now = performance.now();
    this.budget = Math.min(
      BURST_CAPACITY,
      this.budget + (now - this.lastPacket) * PACKETS_PER_SECOND / 1000,
    );
    this.lastPacket = now;
    // Dropping arbitrary launches or deaths would desynchronize the round.
    if (--this.budget < 0) return this.scheduleDisconnect();
    const packetJSON = parsePacket(packet);
    if (!packetJSON) return;
    const operation = packetJSON.type;
    if (!this.user && operation !== "login") return;
    if (["lobbyMessage", "roomMessage", "privateMessage"].includes(operation)) {
      packetJSON.message = messageText(packetJSON.message);
      if (!packetJSON.message) return;
    }
    switch (operation) {
      case "noop": {
        // TODO - check how to add a "pong" function
        // to send a message back when the server
        // sends a "ping"
        // NOOP, heartbeat
        break;
      }

      case "login": {
        this.receiveLogin(packetJSON);
        break;
      }

      case "logout": {
        this.handleUserDisconnect();
        this.socket.close();
        break;
      }

      case "listUsers": {
        this.sendUsersInfo();
        break;
      }

      case "listRooms": {
        this.sendRooms();
        break;
      }

      case "createRoom": {
        this.receiveCreateRoom(packetJSON);
        break;
      }

      case "changeTeam": {
        this.receiveChangeTeam(packetJSON);
        break;
      }

      case "joinRoom": {
        // case 21:
        this.receiveJoinRoom(packetJSON);
        break;
      }

      case "leaveRoom": {
        // case 22:
        this.receiveLeaveRoom();
        break;
      }

      case "lobbyMessage": {
        // case 5:
        this.receiveLobbyMessage(packetJSON);
        break;
      }

      case "roomMessage": {
        // case 18:
        this.receiveRoomMessage(packetJSON);
        break;
      }

      case "privateMessage": {
        // case 6:
        this.receivePrivateMessage(packetJSON);
        break;
      }

      case "userState": {
        // case 106:
        this.receiveUserState(packetJSON);
        break;
      }

      case "launchPowerup": {
        if (this.user?.roomId && this.user.isAlive &&
            this.server.roomManager.rooms.get(this.user.roomId)?.status === RoomStatus.PLAYING) {
          this.user.launch(packetJSON.shotId);
        }
        break;
      }

      case "discardPowerup": {
        this.user?.discardShot(packetJSON.shotId);
        break;
      }

      case "sendPowerup": {
        // case 107:
        this.receivePowerup(packetJSON);
        break;
      }

      case "userEvent": {
        // case 109:
        this.receiveUserEvent(packetJSON);
        break;
      }

      case "userDestroyed": {
        // case 110:
        this.receiveUserDestroyed(packetJSON);
        break;
      }

      case "startGame": {
        // case 30:
        this.receiveStartGame(packetJSON);
        break;
      }

      default:
        break;
    }
    return operation;
  }
}

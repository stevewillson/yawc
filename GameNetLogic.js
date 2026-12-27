import { isShipType } from "./ShipType.js";
import { parsePacket } from "./Protocol.js";
import { RoomStatus } from "./RoomStatus.js";
import { ClientRoomManager } from "./ClientRoomManager.js";
import { ClientUserManager } from "./ClientUserManager.js";
import { Effects } from "./Effects.js";
import { Network } from "./Network.js";

export class GameNetLogic {
  constructor(gamePanel) {
    this.gamePanel = gamePanel;

    this.clientUserManager = new ClientUserManager(this);
    this.clientRoomManager = new ClientRoomManager(this);

    this.userId = undefined;
    this.roomId = undefined;
    this.network = undefined;

    this.effects = new Effects();
  }

  login(username, address) {
    if (this.network) return;
    this.effects.unlock();
    this.gamePanel.connection(this.retry ? "Reconnecting…" : "Connecting…");
    this.network = new Network(this);
    this.network.login(1, 0, 1, username, address);
  }

  logout(message = "", interrupted = false) {
    this.retry = interrupted;
    this.gamePanel.connection(interrupted ? "Connection interrupted" : "Disconnected");
    this.network?.disconnect();
    this.network = null;
    this.roomId = this.userId = this.username = null;
    this.session = null;
    this.clientUserManager.users.clear();
    this.clientRoomManager.rooms = [];
    this.gamePanel.showLogin();
    this.gamePanel.loginPanel.setStatus(message);
  }

  finishLogin(userId, username) {
    this.userId = userId;
    this.username = username;
    this.session = { rounds: 0, wins: 0, kills: 0 };
    this.roomId = null;
    this.gamePanel.showLobby();

    // list users and rooms
    this.network.listUsers();
    this.network.listRooms();
  }

  handleRoomStatusChange(roomId, status, countdown) {
    if (!this.clientRoomManager.setRoomStatus(roomId, status, countdown)) return;

    if (status === RoomStatus.DELETE) {
      const index = this.clientRoomManager.removeRoom(roomId);
      if (index != null) this.gamePanel.lobbyPanel?.removeRoom(roomId, index);
      return;
    }
    if (this.roomId !== roomId) return;
    const panel = this.gamePanel.roomPanel;
    panel.setTeamEnabled?.(status === RoomStatus.IDLE);
    if (status === RoomStatus.COUNTDOWN) this.effects.play("fire");
    if (status === RoomStatus.GAMEOVER) panel.game.gameOver = true;
  }

  /** Dispatch one validated WebSocket text frame to state and panel handlers. */
  processPackets(packet) {
    const packetJSON = parsePacket(packet);
    if (!packetJSON) return;
    const type = packetJSON.type;
    switch (type) {
      case "loginFailure": {
        this.logout(packetJSON.message);
        break;
      }

      case "pong":
        this.network?.pong();
        break;
      case "loginSuccess": {
        if (typeof packetJSON.userId !== "string" || !packetJSON.userId ||
            typeof packetJSON.username !== "string" || this.userId != null) break;
        this.retry = false;
        this.network?.connected(packetJSON.heartbeat === true);
        this.gamePanel.connection("Connected");
        this.finishLogin(packetJSON.userId, packetJSON.username);
        break;
      }

      case "logout": {
        if (this.clientUserManager.removeUser(packetJSON.userId)) {
          this.gamePanel.lobbyPanel?.userListPanel.remove(packetJSON.userId);
        }
        break;
      }

      case "roomInfo": {
        const room = this.clientRoomManager.addRoom(packetJSON.room);
        if (room) this.gamePanel.lobbyPanel?.addRoom(room);
        break;
      }

      case "userInfo": {
        const user = packetJSON.user;
        if (!user || typeof user.userId !== "string" || !user.userId ||
            typeof user.username !== "string") break;
        const player = this.clientUserManager.updateUser(user);
        this.gamePanel.lobbyPanel?.updateUser(player);
        break;
      }

      case "leaveRoom": {
        const userId = packetJSON.userId;

        const user = this.clientUserManager.users.get(userId);
        if (user?.roomId == null) break;
        const roomId = user.roomId;

        // Stop the loop while the departing player still owns its sprites.
        if (this.userId == userId) {
          this.roomId = null;
          this.gamePanel.showLobby();
        }

        const change = this.clientRoomManager.removeUserFromRoom(userId);
        if (change) this.gamePanel.lobbyPanel?.updateMembership(change.user, change.room, change.slot);

        // another user has left the room that this user is in
        if (roomId == this.roomId && userId != this.userId) {
          this.gamePanel.roomPanel.game.requestSidebar(true);
        }

        break;
      }

      // receive a room status change message
      case "roomStatusChange": {
        this.handleRoomStatusChange(
          packetJSON.roomId,
          packetJSON.status,
          packetJSON.countdown
        );
        break;
      }

      case "startGame": {
        const game = this.gamePanel.roomPanel?.game;
        if (game && this.roomId != null && packetJSON.roomId === this.roomId &&
            game.room.status === RoomStatus.PLAYING && game.mode !== "playing") {
          game.handleGamePacket(packetJSON);
        }
        break;
      }

      case "teamChange":
      case "userEvent":
      case "receivePowerup":
      case "userState":
      case "userDestroyed":
      case "gameEnd":
        if (this.roomId != null) this.gamePanel.roomPanel?.game?.handleGamePacket(packetJSON);
        break;

      case "roomWins": {
        if (packetJSON.roomId !== this.roomId || !Array.isArray(packetJSON.roomUsers)) break;
        const room = this.clientRoomManager.getRoomById(this.roomId);
        if (!room || packetJSON.roomUsers.some(entry =>
          !Number.isInteger(entry?.slot) || entry.slot < 0 || room.getUserId(entry.slot) == null ||
          !Number.isSafeInteger(entry.winCount) || entry.winCount < 0 ||
          !Number.isSafeInteger(entry.killCount) || entry.killCount < 0 ||
          (entry.shipType !== undefined && !isShipType(entry.shipType)) ||
          (entry.teamId !== undefined && ![0, 1, 2].includes(entry.teamId))
        )) break;
        for (const { slot, teamId, shipType, winCount, killCount } of packetJSON.roomUsers) {
          const userId = room.getUserId(slot);
          const user = this.clientUserManager.users.get(userId);
          if (!user) continue;
          // Older servers only include scores. Keep any local selection made since joining.
          if (userId !== this.userId) {
            user.teamId = teamId ?? user.teamId;
            user.shipType = shipType ?? user.shipType;
          }
          user.wins = winCount;
          user.kills = killCount;
          user.refresh = true;
        }
        this.gamePanel.roomPanel.game.requestSidebar(true);
        break;
      }

      case "joinRoom": {
        const { roomId, userId, slot, teamId, shipType } = packetJSON;
        const user = this.clientUserManager.users.get(userId);
        if (!user || typeof roomId !== "string" || !Number.isInteger(slot)) break;
        // A newly created room already includes its creator in roomInfo. Only the
        // first join confirmation should open the game or reset a player's state.
        const creator = userId === this.userId && this.roomId == null &&
          user.roomId === roomId && user.slot === slot &&
          this.clientRoomManager.getRoomById(roomId)?.getUserId(slot) === userId;
        if (!creator && !this.clientRoomManager.addUserToRoom(
          roomId, userId, slot, shipType, teamId,
        )) break;
        if (!creator) this.gamePanel.lobbyPanel?.updateMembership(
          user, this.clientRoomManager.getRoomById(roomId), slot,
        );
        if (userId === this.userId) {
          this.roomId = roomId;
          this.gamePanel.showRoom();
          this.gamePanel.roomPanel.game.start();
        } else if (roomId === this.roomId) {
          this.gamePanel.roomPanel.game.requestSidebar(true);
        }
        break;
      }

      case "incorrectRoomPassword":
        this.gamePanel.lobbyPanel.showPasswordError();
        break;

      case "roomMessage": {
        const sender = this.clientUserManager.users.get(packetJSON.fromUserId);
        if (sender) this.gamePanel.roomPanel.roomChatPanel?.append(sender.username, packetJSON.message);
        break;
      }

      case "lobbyMessage":
      case "privateMessage": {
        const sender = this.clientUserManager.users.get(packetJSON.fromUserId);
        if (!sender) break;
        let label = sender.username;
        if (type === "privateMessage") {
          const recipient = this.clientUserManager.users.get(packetJSON.toUserId);
          label = sender.userId === this.userId
            ? "[Private to " + (recipient?.username ?? "departed player") + "]"
            : "[Private] " + label;
        }
        this.gamePanel.lobbyPanel.chatPanel.append(label, packetJSON.message);
        break;
      }

    }
  }

  handleJoinRoom(roomId) {
    const room = this.clientRoomManager.getRoomById(roomId);
    if (room) this.gamePanel.lobbyPanel.joinRoom(room);
  }

  handleLeaveRoom() {
    // Keep membership intact until the server confirms the departure.
    this.network.leaveRoom();
  }
}

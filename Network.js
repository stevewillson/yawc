import { PROTOCOL_VERSION } from "./Protocol.js";
import { GameSettings } from "./GameSettings.js";

const LOGIN_TIMEOUT_MS = 15000;
const HEARTBEAT_INTERVAL_MS = 15000;
const REPLY_TIMEOUT_MS = 10000;
const SLEEP_GRACE_MS = 5000;

export class Network {
  socket;
  gameNetLogic;

  constructor(gameNetLogic) {
    this.gameNetLogic = gameNetLogic;
  }

  login(gameId, majorVersion, minorVersion, username, address) {
    let socket;
    try {
      socket = new WebSocket(GameSettings.socketUrl(window.location, address));
    } catch {
      this.gameNetLogic.logout("Check the server address. Use wss:// on HTTPS pages.");
      return;
    }
    this.socket = socket;
    this.deadline = setTimeout(() => this.connectionLost(socket, "Login timed out."), LOGIN_TIMEOUT_MS);
    socket.onclose = socket.onerror = () => this.connectionLost(socket);
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.sendPacket({
        type: "login", username, gameId, majorVersion, minorVersion, clientVersion: PROTOCOL_VERSION,
      });
    };
    socket.onmessage = (e) => {
      if (this.socket === socket) this.gameNetLogic.processPackets(e.data);
    };
  }

  connected(heartbeat) {
    clearTimeout(this.deadline);
    if (!heartbeat) return;
    const socket = this.socket;
    // A resumed tab gets a fresh probe before we declare the connection stale.
    this.probe = () => {
      if (this.socket !== socket || document.hidden) return;
      clearTimeout(this.deadline);
      this.waiting = true;
      const sent = Date.now();
      this.sendPacket({ type: "ping" });
      this.deadline = setTimeout(() => {
        if (document.hidden) return;
        // A sleeping laptop may resume directly in the foreground.
        if (Date.now() - sent > REPLY_TIMEOUT_MS + SLEEP_GRACE_MS) return this.probe();
        this.connectionLost(socket, "Server stopped responding.");
      }, REPLY_TIMEOUT_MS);
    };
    document.addEventListener("visibilitychange", this.probe);
    window.addEventListener("pageshow", this.probe);
    this.probe();
  }

  pong() {
    if (!this.waiting || !this.socket) return;
    this.waiting = false;
    clearTimeout(this.deadline);
    this.deadline = setTimeout(this.probe, HEARTBEAT_INTERVAL_MS);
  }

  connectionLost(socket, reason = "Connection interrupted.") {
    // An error may be followed by close after the player has reconnected.
    if (this.socket !== socket) return;
    this.disconnect();
    this.gameNetLogic.logout(reason + " Log in again to reconnect.", true);
  }

  sendPacket(packet) {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    const data = JSON.stringify(packet);
    try {
      socket.send(data);
      return true;
    } catch {
      // Avoid tearing down the game halfway through a simulation update.
      queueMicrotask(() => this.connectionLost(socket));
      return false;
    }
  }

  joinRoom(roomId, password) {
    let roomPassword = "";
    if (password != null) {
      roomPassword = password;
    }
    const packet = {
      type: "joinRoom",
      roomId,
      password: roomPassword,
    };
    this.sendPacket(packet);
  }

  createRoom(
    password = "",
    isRanked = false,
    isBigRoom = false,
    isTeamRoom = false,
    boardSize = 3,
    isBalancedRoom = false,
    allShips = true,
    allPowerups = true
  ) {
    const packet = {
      type: "createRoom",
      isRanked,
      hasPassword: password.length > 0,
      password,
      isBigRoom,
      allShips,
      allPowerups,
      isTeamRoom,
      boardSize,
      isBalancedRoom,
    };
    this.sendPacket(packet);
  }

  disconnect() {
    if (!this.socket) return;
    const socket = this.socket;
    this.socket = null;
    this.waiting = false;
    clearTimeout(this.deadline);
    if (this.probe) {
      document.removeEventListener("visibilitychange", this.probe);
      window.removeEventListener("pageshow", this.probe);
    }
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    if (socket.readyState < WebSocket.CLOSING) socket.close();
  }

  sendLobbyMessage(message) {
    const packet = {
      type: "lobbyMessage",
      message,
    };
    this.sendPacket(packet);
  }

  sendRoomMessage(message) {
    const packet = {
      type: "roomMessage",
      message,
    };
    this.sendPacket(packet);
  }

  sendPrivateMessage(message, toUserId) {
    const packet = {
      type: "privateMessage",
      message,
      toUserId,
    };
    this.sendPacket(packet);
  }

  changeTeams(teamId) {
    const packet = {
      type: "changeTeam",
      teamId,
    };
    this.sendPacket(packet);
  }

  startGame(roomId) {
    const packet = {
      type: "startGame",
      roomId,
    };
    this.sendPacket(packet);
  }

  listUsers() {
    // request a list of users from the server
    const packet = {
      type: "listUsers",
    };
    this.sendPacket(packet);
  }

  listRooms() {
    // request a list of rooms from the server
    const packet = {
      type: "listRooms",
    };
    this.sendPacket(packet);
  }

  leaveRoom() {
    const packet = {
      type: "leaveRoom",
    };
    this.sendPacket(packet);
  }
}

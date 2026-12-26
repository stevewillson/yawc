import { PROTOCOL_VERSION } from "./Protocol.js";
import { GameSettings } from "./GameSettings.js";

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
    socket.onclose = socket.onerror = () => this.connectionLost(socket);
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.sendPacket({
        type: "login", username, gameId, majorVersion, minorVersion, clientVersion: PROTOCOL_VERSION,
      });
    };
    socket.onmessage = (e) => this.processPackets(e.data);
  }

  connectionLost(socket) {
    // An error may be followed by close after the player has reconnected.
    if (this.socket !== socket) return;
    this.disconnect();
    this.gameNetLogic.logout("Connection closed. Please try again.");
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

  processPackets(packet) {
    this.gameNetLogic.processPackets(packet);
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

  sendNoop() {
    const packet = {
      type: "noop",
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
    console.log(`Sending a packet to create a new room`);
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

  createRoomDefault(password, isRanked) {
    this.createRoom(password, isRanked, false, false, 3, false, false, false);
  }

  disconnect() {
    if (!this.socket) return;
    const socket = this.socket;
    this.socket = null;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    if (socket.readyState < WebSocket.CLOSING) socket.close();
  }

  sendLobbyMessage(fromUserId, message) {
    const packet = {
      type: "lobbyMessage",
      message,
    };
    this.sendPacket(packet);
  }

  sendRoomMessage(fromUserId, message) {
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
    // this.sendGeneric((byte)9, (short)(-2));
    const packet = {
      type: "listUsers",
    };
    this.sendPacket(packet);
  }

  listRooms() {
    // request a list of rooms from the server
    // this.sendGeneric((byte)50, (short)(-2));
    const packet = {
      type: "listRooms",
    };
    this.sendPacket(packet);
  }

  leaveRoom() {
    // this.sendGeneric((byte)22, (short)(-2));
    const packet = {
      type: "leaveRoom",
    };
    this.sendPacket(packet);
  }
}

import { GameSettings } from "./GameSettings.js";

export class Network {
  static = 0;
  socket;
  staticbConnected;
  gameNetLogic;

  constructor(gameNetLogic) {
    this.gameNetLogic = gameNetLogic;
  }

  login(gameId, majorVersion, minorVersion, username) {
    // start a new websocket
    this.socket = new WebSocket(
      `${GameSettings.socketType}://${GameSettings.host}:${GameSettings.port}/${GameSettings.endpoint}/`
    );

    this.socket.onclose = () => this.gameNetLogic.logout("Connection closed. Please try again.");
    this.socket.onopen = () => {
      this.socket.send(JSON.stringify({
        type: "login", username, gameId, majorVersion, minorVersion, clientVersion: 1.2,
      }));
    };
    this.socket.onmessage = (e) => this.processPackets(e.data);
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
    this.socket.send(JSON.stringify(packet));
  }

  sendNoop() {
    const packet = {
      type: "noop",
    };
    this.socket.send(JSON.stringify(packet));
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
    this.socket.send(JSON.stringify(packet));
  }

  createRoomDefault(password, isRanked) {
    this.createRoom(password, isRanked, false, false, 3, false, false, false);
  }

  disconnect() {
    if (!this.socket) return;
    this.socket.onopen = this.socket.onmessage = this.socket.onclose = null;
    this.socket.close();
    this.socket = null;
  }

  sendLobbyMessage(fromUserId, message) {
    const packet = {
      type: "lobbyMessage",
      message,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendRoomMessage(fromUserId, message) {
    const packet = {
      type: "roomMessage",
      message,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendPrivateMessage(message, toUserId) {
    const packet = {
      type: "privateMessage",
      message,
      toUserId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  changeTeams(teamId) {
    const packet = {
      type: "changeTeam",
      teamId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  startGame(roomId) {
    const packet = {
      type: "startGame",
      roomId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  listUsers() {
    // request a list of users from the server
    // this.sendGeneric((byte)9, (short)(-2));
    const packet = {
      type: "listUsers",
    };
    this.socket.send(JSON.stringify(packet));
  }

  listRooms() {
    // request a list of rooms from the server
    // this.sendGeneric((byte)50, (short)(-2));
    const packet = {
      type: "listRooms",
    };
    this.socket.send(JSON.stringify(packet));
  }

  leaveRoom() {
    // this.sendGeneric((byte)22, (short)(-2));
    const packet = {
      type: "leaveRoom",
    };
    this.socket.send(JSON.stringify(packet));
  }
}

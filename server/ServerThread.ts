import { RoomStatus, type RoomStatusValue } from "./RoomStatus.ts";
import { ServerUser } from "./ServerUser.ts";
import { ServerRoom } from "./ServerRoom.ts";
import { Team } from "./Team.ts";
// import { RoomTransitionThread } from "./RoomTransitionThread.ts";

export class ServerThread {
  // moving the TABLE_COUNTDOWN to the ServerRoomManager
  static TABLE_COUNTDOWN = 5;
  server;
  user;
  clientVersion;
  socket;
  clientId;

  constructor(server, socket) {
    this.server = server;
    this.socket = socket;
    this.clientId = crypto.randomUUID();
    this.user = null;
    socket.onopen = () => {
      console.log(`WebSocket Connection Opened`);
    };
    socket.onmessage = (e) => this.processPackets(e.data);
    socket.onclose = () => this.handleUserDisconnect();
    socket.onerror = (error) => console.error("ERROR:", error);
  }

  receiveLogin(packet) {
    console.log("Login attempted...");

    const username = packet.username;
    console.log(`Login from ${username}`);
    // this.password = packet.password;
    // this.gameId = packet.gameId;
    // this.majorVersion = packet.majorVersion;
    // this.minorVersion = packet.minorVersion;
    this.clientVersion = packet.clientVersion;
    this.user = new ServerUser(this.clientId, username);

    if (this.server.userManager.usernameTaken(this.user.username)) {
      this.sendLoginFailed("Username already taken");
      this.server.clients.delete(this);
      return;
    }

    if (this.clientVersion != 1.2) {
      this.sendLoginFailed(
        "Wrong client version, check website for updated client",
      );
      this.server.clients.delete(this);
      return;
    }

    this.sendLoginSucceed();

    // Add user
    this.server.userManager.addUser(this.user);

    // send out user logging in to all clients
    this.server.broadcastUser(this.user.userId);
  }

  handleUserDisconnect() {
    // check if the user was logged in
    this.server.clients.delete(this.clientId);
    if (this.user != null) {
      console.log(`User ${this.user.username} logged out`);
      if (this.user.roomId != null) {
        this.receiveLeaveRoom();
      }
      this.server.userManager.removeUser(this.user);
      this.server.broadcastUserLogout(this.user.userId);
    }
  }

  // receive a user state packet from a client
  receiveUserState(packet) {
    let userId = packet.userId;
    let healthPercent = packet.healthPercent;
    // let numPowerups = packet.numPowerups;
    let powerups = [];
    if (packet.powerups != undefined) {
      powerups = packet.powerups;
    }
    let shipType = packet.shipType;
    // let damagingUser = packet.strDamagedByUser;
    // let damagingPowerup = packet.damagingPowerup;
    // let lostHealth = packet.lostHealth;

    // if this is the user and the ship type has changed,
    // update the server's shipType
    this.user.shipType = shipType;

    // TODO - see why the broadcastUserState is not working
    this.server.broadcastUserState(
      this.user.roomId,
      this.user.userId,
      this.user.slot,
      healthPercent,
      powerups,
      shipType,
    );
  }

  receiveUserDestroyed(packet) {
    let killedBy = packet.killedBy;

    const room = this.server.roomManager.rooms.get(this.user.roomId);

    if (!room || room.status !== RoomStatus.PLAYING || !this.user.isAlive) return;
    this.user.isAlive = false;
    this.server.broadcastUserDestroyed(room.roomId, this.user.userId, killedBy);
    return this.server.roomManager.checkGameEnd(room);
  }

  receiveUserEvent(packet) {
    const eventString = packet.eventString;

    // may want to track some facts about the user here before sending
    // the packet out

    this.server.broadcastUserEvent(this.user.roomId, eventString);
  }

  // TODO - make sure that the message sent from the client is formatted properly
  receiveChangeTeam(packet) {
    const teamId = packet.teamId;
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    if (!room?.isTeamRoom || room.status !== RoomStatus.IDLE) return;
    if (teamId !== Team.GOLDTEAM && teamId !== Team.BLUETEAM) return;
    this.user.teamId = teamId;
    this.server.broadcastTeamChange(this.user.roomId, this.user.slot, teamId);
  }

  receivePowerup(packet) {
    const powerupType = packet.powerupType;
    const toUserId = packet.toUserId;
    const upgradeLevel = packet.upgradeLevel;
    this.server.broadcastPowerup(
      this.user.roomId,
      powerupType,
      this.user.userId,
      toUserId,
      0,
    );
  }

  receiveCreateRoom(packet) {
    let password = "";

    const isRanked = packet.isRanked;
    const hasPassword = packet.hasPassword;

    if (hasPassword) {
      password = packet.password;
    }

    const isBigRoom = packet.isBigRoom;
    const allShipsAllowed = packet.allShips;
    const allPowerupsAllowed = packet.allPowerups;
    const isTeamRoom = packet.isTeamRoom;
    const boardSize = packet.boardSize;
    const isBalancedRoom = packet.isBalancedRoom;

    if (this.user.roomId != null) { // prevents spam clicking create room from doing anything
      return;
    }

    let room = new ServerRoom(
      isRanked,
      password,
      isBigRoom,
      allShipsAllowed,
      allPowerupsAllowed,
      isTeamRoom,
      boardSize,
      isBalancedRoom,
    );

    // add the user to the room by the user object
    // we can get the username from the user

    const slot = 0;
    const teamId = isTeamRoom ? Team.GOLDTEAM : Team.NOTEAM;

    // TODO - check if '-1' returned, there was an error adding the user to the table
    this.server.roomManager.addRoom(room);
    this.server.broadcastRoom(room.roomId);

    this.server.roomManager.addUserToRoom(room.roomId, this.user.userId);
    this.server.broadcastJoinRoom(
      room.roomId,
      this.user.userId,
      slot,
      this.user.shipType,
      teamId,
    );
  }

  receiveJoinRoom(packet) {
    const roomId = packet.roomId;
    const password = packet.password;
    const room = this.server.roomManager.rooms.get(roomId);
    // check for undefined if there is no room with that id
    if (room == undefined || room.isFull() || this.user.roomId != null || room.status !== RoomStatus.IDLE) {
      // room doesn't exist, is full, or the user is already in the room
      return;
    }

    const teamId = room.isTeamRoom ? Team.GOLDTEAM : Team.NOTEAM; // Gold team is default when joining

    if (!room.isPrivate || password == room.password) {
      let slot = this.server.roomManager.addUserToRoom(
        roomId,
        this.user.userId,
      );

      this.server.broadcastJoinRoom(
        room.roomId,
        this.user.userId,
        slot,
        this.user.shipType,
        teamId,
      );
      this.sendRoomWins(room);
    } else { // user entered the wrong password to join the room
      this.sendIncorrectRoomPassword();
    }
  }

  // received a packet from the client to leave a room
  receiveLeaveRoom() {
    // get the room from the user's Id
    const room = this.server.roomManager.rooms.get(this.user.roomId);
    if (!room) return;
    this.server.roomManager.removeUserFromRoom(room.roomId, this.user.userId);
    this.server.broadcastLeaveRoom(this.user.userId);
    if (room.numUsers() <= 0) {
      this.server.broadcastRoomStatusChange(room.roomId, RoomStatus.DELETE, -1);
      this.server.roomManager.removeRoom(room.roomId);
      return;
    }
    return this.server.roomManager.checkGameEnd(room);
  }

  receiveLobbyMessage(packet) {
    let message = packet.message;
    this.server.broadcastLobbyMessage(this.user.userId, message);
  }

  receiveRoomMessage(packet) {
    let message = packet.message;
    if (this.user.roomId != null) {
      this.server.broadcastRoomMessage(
        this.user.roomId,
        this.user.userId,
        message,
      );
    }
  }

  receivePrivateMessage(packet) {
    let message = packet.message;
    const toUserId = packet.toUserId;

    this.server.sendPrivateMessage(
      this.user.userId,
      toUserId,
      message,
    );
  }

  // client sent the 'startGame' packet from the room
  receiveStartGame(packet: { roomId: string }) {
    if (this.user.roomId !== packet.roomId) return;
    return this.server.roomManager.startGameTransition(packet.roomId);
  }

  sendLobbyMessage(fromUserId: string, message: string) {
    // 	byte opcode = isForLobby ? (byte)5 : (byte)18;
    const packet = {
      type: "lobbyMessage",
      fromUserId,
      message,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendRoomMessage(fromUserId: string, message: string) {
    // 	byte opcode = isForLobby ? (byte)5 : (byte)18;
    const packet = {
      type: "roomMessage",
      fromUserId,
      message,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendPrivateMessage(fromUserId: string, toUserId: string, message: string) {
    // 	byte opcode = 6;
    const packet = {
      type: "privateMessage",
      fromUserId,
      toUserId,
      message,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendRoomStatusChange(roomId: string, status: RoomStatusValue, countdown: number | null) {
    this.socket.send(JSON.stringify({ type: "roomStatusChange", roomId, status, countdown }));
  }

  sendTeamChange(slot, teamId) {
    // 	byte opcode = 80;
    // 	byte opcode2 = 121;
    const packet = {
      type: "teamChange",
      slot,
      teamId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendLoginSucceed() {
    const packet = {
      type: "loginSuccess",
      userId: this.user.userId,
      username: this.user.username,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendLoginFailed(errorMsg) {
    const packet = {
      type: "error",
      message: errorMsg,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendUserInfo(user) {
    // byte opcode = 13;
    const packet = {
      type: "userInfo",
      user,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendUsersInfo() {
    // Send current user list to client
    this.server.userManager.users.forEach((user) => {
      this.sendUserInfo(user);
    });
  }

  teamSlots(room: ServerRoom) {
    return room.userIds.map((id) => this.server.userManager.users.get(id)?.teamId ?? Team.NOTEAM);
  }

  sendRoom(room) {
    // TODO - don't store the password in the room,
    // make a roomPasswordManager for the server
    // to check if the password is correct
    // byte opcode = 101;
    const packet = {
      type: "roomInfo",
      room: { ...room, teams: this.teamSlots(room) },
    };
    this.socket.send(JSON.stringify(packet));
  }

  // send the current list of rooms
  sendRooms() {
    this.server.roomManager.rooms.forEach((room) => {
      // if (room != null) {
      this.sendRoom(room);
      // }
    });
  }

  sendUserLogout(userId) {
    // 	byte opcode = 14;
    const packet = {
      type: "logout",
      userId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendGameStart(roomId) {
    // 	byte opcode = 80;
    // 	byte opcode2 = 100;

    const packet = {
      type: "startGame",
      teams: this.teamSlots(this.server.roomManager.rooms.get(roomId)),
      roomId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendJoinRoom(roomId, userId, slot, shipType, teamId) {
    const room = this.server.roomManager.rooms.get(roomId);
    const user = this.server.userManager.users.get(userId);

    // TODO - remove this section to only handle passwords
    // on the server
    let roomPassword = "";
    if (user.roomId == roomId) {
      roomPassword = room.password;
    }

    // 	byte opcode = 102;
    const packet = {
      type: "joinRoom",
      roomId,
      userId,
      slot,
      shipType,
      teamId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendIncorrectRoomPassword() {
    // 	byte opcode = 103;
    const packet = {
      type: "incorrectRoomPassword",
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendLeaveRoom(userId) {
    // 	byte opcode = 65;
    const packet = {
      type: "leaveRoom",
      userId,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendRoomWins(room) {
    let roomUsers: { slot: number; winCount: number }[] = [];
    room.userIds.forEach((userId) => {
      // resolve the userId to a user
      const user = this.server.userManager.users.get(userId);
      if (user != null) {
        roomUsers.push({
          slot: user.slot,
          winCount: room.winCountOf(user.slot),
        });
      }
    });

    // 	byte opcode = 80;
    // 	byte opcode2 = 120;
    const packet = {
      type: "roomWins",
      numUsers: room.numUsers,
      roomUsers: roomUsers,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendPowerup(powerupType, fromUserId, toUserId, b2) {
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
    this.socket.send(JSON.stringify(packet));
  }

  sendUserState(userId, slot, healthPercent, powerups, shipType) {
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
    this.socket.send(JSON.stringify(packet));
  }

  sendUserEvent(eventString) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 109;
    const packet = {
      type: "userEvent",
      eventString,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendUserDestroyed(destroyedUserId, killerSlot) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = 110;
    const packet = {
      type: "userDestroyed",
      destroyedUserId,
      killerSlot,
    };
    this.socket.send(JSON.stringify(packet));
  }

  sendGameEnd(room) {
    // 	byte opcode1 = 80;
    // 	byte opcode2 = room.isTeamRoom() ? (byte)112 : (byte)111;
    const packet = {
      type: "gameEnd",
      isTeamRoom: room.isTeamRoom,
      winnerSlot: room.winnerSlot,
      wins: room.wins,
    };
    this.socket.send(JSON.stringify(packet));
  }

  processPackets(packet) {
    // read the packet that was received from the client
    // get the JSON from the packet
    const packetJSON = JSON.parse(packet);
    let operation = packetJSON.type;
    console.log(`Received ${operation} type packet`);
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

      // get a 'sendPowerup' message from the client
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

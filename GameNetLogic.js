import { isShipType } from "./ShipType.js";
import { parsePacket } from "./Protocol.js";
import { RoomStatus } from "./RoomStatus.js";
import { ClientRoomManager } from "./ClientRoomManager.js";
import { ClientUserManager } from "./ClientUserManager.js";
import { Network } from "./Network.js";

export class GameNetLogic {
  constructor(gamePanel) {
    this.gamePanel = gamePanel;

    this.icons = ["icon1", "icon2"];

    // create the client user and room managers
    // used to track the users and rooms clientside
    this.clientUserManager = new ClientUserManager(this);
    this.clientRoomManager = new ClientRoomManager(this);

    this.userId = undefined;
    this.roomId = undefined;
    this.lastWhisperer = undefined;
    this.network = undefined;

    this.soundOn = true;
  }

  toggleSound() {
    this.soundOn = !this.soundOn;
    // get teh room panel's toggleSound button
    const toggleSoundButton = document.getElementById("toggleSoundButton");
    if (this.soundOn) {
      toggleSoundButton.innerText = "Sound off";
    } else {
      toggleSoundButton.innerText = "Sound on";
    }
  }

  // login
  login(username, address) {
    if (this.network) return;
    this.network = new Network(this);
    this.network.login(1, 0, 1, username, address);
  }

  logout(message = "") {
    this.network?.disconnect();
    this.network = null;
    this.roomId = this.userId = this.username = null;
    this.clientUserManager.users.clear();
    this.clientRoomManager.rooms = [];
    this.gamePanel.showLogin();
    this.gamePanel.loginPanel.setStatus(message);
  }

  finishLogin(userId, username) {
    this.userId = userId;
    this.username = username;
    this.roomId = null;
    this.gamePanel.showLobby();
    this.gamePanel.lobbyPanel.updateUsername(this.username);

    // list users and rooms
    this.network.listUsers();
    this.network.listRooms();
  }

  handleRoomStatusChange(roomId, status, countdown) {
    if (!this.clientRoomManager.setRoomStatus(roomId, status, countdown)) return;

    const team = this.gamePanel.roomPanel?.teamSelect;
    if (this.roomId === roomId && team) team.disabled = status !== RoomStatus.IDLE;
    switch (status) {
      case RoomStatus.IDLE:
      case RoomStatus.PLAYING: {
        if (this.roomId == roomId) {
          this.gamePanel.roomPanel.setInCountdown(false, countdown);
        }
        break;
      }

      case RoomStatus.COUNTDOWN: {
        if (this.roomId == roomId) {
          // play a "weapon firing"
          if (this.gamePanel.roomPanel.game.gameNetLogic.soundOn) {
            this.gamePanel.roomPanel.game.fireSound.play();
          }

          // set the room in the countdown phase if it is the room we are in
          this.gamePanel.roomPanel.setInCountdown(true, countdown);
        }
        break;
      }

      // we also set that the game is over when receiving a "gameEnd" packet
      // this is sent through a room status change
      case RoomStatus.GAMEOVER: {
        if (this.roomId === roomId) {
          // set the game status to gameOver
          this.gamePanel.roomPanel.game.gameOver = true;
        }
        break;
      }

      case RoomStatus.DELETE: {
        // remove the table if it should be deleted
        this.clientRoomManager.removeRoom(roomId);
        break;
      }

      default:
        break;
    }
  }

  processPackets(packet) {
    const packetJSON = parsePacket(packet);
    if (!packetJSON) return;
    const type = packetJSON.type;
    switch (type) {
      case "loginFailure": {
        this.logout(packetJSON.message);
        break;
      }

      case "loginSuccess": {
        if (typeof packetJSON.userId !== "string" || !packetJSON.userId ||
            typeof packetJSON.username !== "string" || this.userId != null) break;
        this.finishLogin(packetJSON.userId, packetJSON.username);
        break;
      }

      case "logout": {
        if (!this.clientUserManager.users.has(packetJSON.userId)) break;
        this.clientUserManager.removeUser(packetJSON.userId);
        // also remove the user from the rooms that the user is in
        break;
      }

      case "roomInfo": {
        // receive a list of rooms from the server
        this.clientRoomManager.addRoom(packetJSON.room);
        break;
      }

      case "userInfo": {
        const user = packetJSON.user;
        if (!user || typeof user.userId !== "string" || !user.userId ||
            typeof user.username !== "string") break;
        if (this.clientUserManager.users.has(user.userId)) {
          this.clientUserManager.updateUser(packetJSON.user);
        } else {
          // add the user now with the client user manager
          this.clientUserManager.addUser(packetJSON.user);
        }
        break;
      }

      case "leaveRoom": {
        const userId = packetJSON.userId;

        // get the user and the roomId before the user is removed from the room
        const user = this.clientUserManager.users.get(userId);
        if (user?.roomId == null) break;
        const roomId = user.roomId;

        // first show the lobby so errors don't
        // happen when redrawing
        if (this.userId == userId) {
          this.roomId = null;
          this.gamePanel.showLobby();
        }

        this.clientRoomManager.removeUserFromRoom(userId);

        // another user has left the room that this user is in
        if (roomId == this.roomId && userId != this.userId) {
          this.gamePanel.roomPanel.game.requestSidebar(true);
        }

        break;
      }

      // receive a room status change message
      case "roomStatusChange": {
        //                 final short tableId = dataInputStream.readShort();
        //                 final byte status = dataInputStream.readByte();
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
        if (userId === this.userId) {
          this.roomId = roomId;
          this.gamePanel.showRoom();
          this.gamePanel.roomPanel.game.start();
        } else if (roomId === this.roomId) {
          this.gamePanel.roomPanel.game.requestSidebar(true);
        }
        break;
      }

      //             case 4: {
      //                 String utf = null;
      //                 try {
      //                     utf = dataInputStream.readUTF();
      //                 }
      //                 catch (Exception ex2) {}
      //                 this.disconnect((utf == null) ? "Logged out" : utf);
      //                 break;
      //             }

      case "incorrectRoomPassword":
        window.alert("Incorrect room password");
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
        const label = type === "privateMessage" ? "[Private] " : "";
        this.gamePanel.lobbyPanel.chatPanel.append(label + sender.username, packetJSON.message);
        break;
      }

      // send a private message
      // public void sendPrivateMessage(String fromUser, String toUser, String message) {
      //             case 6: {
      //                 final String utf2 = dataInputStream.readUTF();
      //                 final String utf3 = dataInputStream.readUTF();
      //                 final String utf4 = dataInputStream.readUTF();
      //                 final CFUserElement user = this.getUser(utf2);
      //                 if (user != null && user.getIgnored()) {
      //                     return;
      //                 }
      //                 String s;
      //                 String s2;
      //                 if (utf2.equalsIgnoreCase(this.username)) {
      //                     s = "[to " + utf3;
      //                     s2 = utf3;
      //                 }
      //                 else {
      //                     if (!utf3.equalsIgnoreCase(this.username)) {
      //                         return;
      //                     }
      //                     s = "[from " + utf2;
      //                     this.lastWhisperer = utf2;
      //                     s2 = utf2;
      //                 }
      //                 final String string = s + "]";
      //                 this.pnlGame.getPlayingPanel().getChatPanel().addLine(s2, string, utf4, null);
      //                 this.pnlGame.getLobbyPanel().getChatPanel().addLine(s2, string, utf4, null);
      //                 break;
      //             }
      // sendGlobalMessage
      //             case 5:
      //             case 18: {
      //                 final String username = dataInputStream.readUTF();
      //                 final String message = dataInputStream.readUTF();
      //                 final CFUserElement user2 = this.getUser(username);
      //                 if (user2 != null && user2.getIgnored()) {
      //                     return;
      //                 }
      //                 ((byte1 == 5) ? this.pnlGame.getLobbyPanel().getChatPanel() : this.pnlGame.getPlayingPanel().getChatPanel()).addLine(username, message);
      //                 break;
      //             }

      //             case 9: {
      //                 for (short short1 = dataInputStream.readShort(), n2 = 0; n2 < short1; ++n2) {
      //                     this.myAddUser(dataInputStream);
      //                 }
      //                 break;
      //             }
      //             case 41: {
      //                 final short short2 = dataInputStream.readShort();
      //                 final String utf8 = dataInputStream.readUTF();
      //                 final byte byte2 = dataInputStream.readByte();
      //                 if (short2 == this.tableId) {
      //                     this.pnlGame.getPlayingPanel().getGameBoard().getModel().setTeam(utf8, byte2);
      //                     return;
      //                 }
      //                 break;
      //             }
      //             case 50: {
      //                 final CFTablePanel tablePanel = this.pnlGame.getLobbyPanel().getTablePanel();
      //                 for (short short3 = dataInputStream.readShort(), n3 = 0; n3 < short3; ++n3) {
      //                     final short short4 = dataInputStream.readShort();
      //                     final byte byte3 = dataInputStream.readByte();
      //                     final boolean b = dataInputStream.readByte() == 1;
      //                     final boolean b2 = dataInputStream.readByte() == 1;
      //                     final boolean b3 = dataInputStream.readByte() == 1;
      //                     final boolean b4 = dataInputStream.readByte() == 1;
      //                     byte byte4 = -1;
      //                     boolean b5 = false;
      //                     if (b4) {
      //                         byte4 = dataInputStream.readByte();
      //                         b5 = (dataInputStream.readByte() == 1);
      //                     }
      //                     final String[][] tableOptions = this.readTableOptions(dataInputStream);
      //                     if (tablePanel.findTable(short4) == null) {
      //                         tablePanel.addTable(short4, b3 ? 8 : 4);
      //                     }
      //                     tablePanel.setTableStatus(short4, byte3, 0);
      //                     //tablePanel.findTable(short4).setOptions(b, b2, b4, byte4, b5, tableOptions);
      //                     for (short short5 = dataInputStream.readShort(), n4 = 0; n4 < short5; ++n4) {
      //                         final byte byte5 = dataInputStream.readByte();
      //                         final String utf9 = dataInputStream.readUTF();
      //                         tablePanel.addUserToTable(short4, utf9, byte5);
      //                         this.setTableForUser(utf9, short4);
      //                     }
      //                 }
      //                 break;
      //             }
      // causes a room reset
      // TODO find where the server sends this packet
      // this may not be sent by the ServerThread.java
      //             case 20: {
      //                 if (dataInputStream.readByte() == 1) {
      //                     final short short6 = dataInputStream.readShort();
      //                     final String utf10 = dataInputStream.readUTF();
      //                     final boolean b6 = dataInputStream.readByte() == 1;
      //                     final boolean b7 = dataInputStream.readByte() == 1;
      //                     byte byte6 = -1;
      //                     boolean b8 = false;
      //                     if (b7) {
      //                         byte6 = dataInputStream.readByte();
      //                         b8 = (dataInputStream.readByte() == 1);
      //                     }
      //                     final String[][] tableOptions2 = this.readTableOptions(dataInputStream);
      //                     final CFTablePanel tablePanel2 = this.pnlGame.getLobbyPanel().getTablePanel();
      //                     if (tablePanel2.findTable(short6) == null) {
      //                         tablePanel2.addTable(short6, b6 ? 8 : 4);
      //                     }
      //                     //tablePanel2.findTable(short6).setOptions(false, utf10.length() > 0, b7, byte6, b8, tableOptions2);
      //                     this.setInTable(short6, 0, (utf10.length() == 0) ? null : utf10);
      //                     return;
      //                 }
      //                 break;
      //             }
      //             case 60: {
      //                 final CFTablePanel tablePanel3 = this.pnlGame.getLobbyPanel().getTablePanel();
      //                 final short tableId = dataInputStream.readShort();
      //                 final byte status = dataInputStream.readByte();
      //                 final String username = dataInputStream.readUTF();
      //                 final boolean isRanked = dataInputStream.readByte() == 1;
      //                 final boolean isPrivate = dataInputStream.readByte() == 1;
      //                 final int numUserSlots = (dataInputStream.readByte() == 1) ? 8 : 4;
      //                 final boolean isTeamTable = dataInputStream.readByte() == 1;
      //                 byte boardSize = -1;
      //                 boolean isBalancedTable = false;
      //                 if (isTeamTable) {
      //                   boardSize = dataInputStream.readByte();
      //                     isBalancedTable = (dataInputStream.readByte() == 1);
      //                 }
      //                 final String[][] tableOptions = this.readTableOptions(dataInputStream);
      //                 if (tablePanel3.findTable(tableId) == null) {
      //                     tablePanel3.addTable(tableId, numUserSlots);
      //                 }
      //                 tablePanel3.setTableStatus(tableId, status, 0);
      //                 tablePanel3.addUserToTable(tableId, username, (byte)0);
      //                 this.setTableForUser(username, tableId);
      //                 //tablePanel3.findTable(tableId).setOptions(isRanked, isPrivate, isTeamTable, boardSize, isBalancedTable, tableOptions);
      //                 if (username.equals(this.username)){
      //                     this.setInTable(tableId, 0, (username.length() == 0) ? null : username);
      //                     this.pnlGame.getPlayingPanel().repaint();
      //                     return;
      //                 }
      //                 break;
      //             }
      //             case 21: {
      //                 if (dataInputStream.readByte() == 1) {
      //                     String utf12 = null;
      //                     final CFPrivateTableDialog privateTableDialog = this.findPrivateTableDialog();
      //                     if (privateTableDialog != null) {
      //                         privateTableDialog.handleClosing();
      //                     }
      //                     final short short8 = dataInputStream.readShort();
      //                     final byte byte9 = dataInputStream.readByte();
      //                     if (dataInputStream.readByte() == 1) {
      //                         utf12 = dataInputStream.readUTF();
      //                     }
      //                     this.setInTable(short8, byte9, utf12);
      //                     this.pnlGame.getPlayingPanel().getGameBoard().readJoin(dataInputStream);
      //                     return;
      //                 }
      //                 final CFPrivateTableDialog privateTableDialog2 = this.findPrivateTableDialog();
      //                 if (privateTableDialog2 != null) {
      //                     privateTableDialog2.setStatus(dataInputStream.readUTF());
      //                     return;
      //                 }
      //                 break;
      //             }
      //             case 64: {
      //                 final short short9 = dataInputStream.readShort();
      //                 final String utf13 = dataInputStream.readUTF();
      //                 final byte byte10 = dataInputStream.readByte();
      //                 final byte byte11 = dataInputStream.readByte();
      //                 this.pnlGame.getLobbyPanel().getTablePanel().addUserToTable(short9, utf13, byte10);
      //                 this.setTableForUser(utf13, short9);
      //                 if (this.tableId == short9 && this.bInATable) {
      //                     final CFUserElement user3 = this.getUser(utf13);
      //                     this.pnlGame.getPlayingPanel().getGameBoard().addUser(utf13, user3.getRank(), byte11, user3.getIcons(), byte10);
      //                     return;
      //                 }
      //                 break;
      //             }

      //             case 65: {
      //                 final CFTablePanel tablePanel4 = this.pnlGame.getLobbyPanel().getTablePanel();
      //                 final short tableId = dataInputStream.readShort();
      //                 final String username = dataInputStream.readUTF();
      //                 tablePanel4.removeUserFromTable(tableId, username);
      //                 this.setTableForUser(username, -1);
      //                 if (this.bInATable && this.tableId == tableId) {
      //                     this.pnlGame.getPlayingPanel().getGameBoard().removeUser(username);
      //                     return;
      //                 }
      //                 break;
      //             }

      // sendTableStatusChange
      //             case 66: {
      //                 final short tableId = dataInputStream.readShort();
      //                 final byte status = dataInputStream.readByte();
      //                 this.handleTableStatusChange(tableId, status, (short)((status == 3) ? dataInputStream.readShort() : -1));
      //                 break;
      //             }
      //             case 27: {
      //                 final CreditsPanel creditsPanel = this.pnlGame.getPlayingPanel().getCreditsPanel();
      //                 creditsPanel.setTotalCredits(dataInputStream.readInt());
      //                 int credits = creditsPanel.getCredits() - dataInputStream.readShort();
      //                 if (credits < 0) {
      //                     credits = 0;
      //                 }
      //                 creditsPanel.setCredits(credits);
      //                 break;
      //             }
      //             case 75: {
      //                 final short short12 = dataInputStream.readShort();
      //                 for (byte byte13 = dataInputStream.readByte(), b13 = 0; b13 < byte13; ++b13) {
      //                     final String utf15 = dataInputStream.readUTF();
      //                     final short short13 = dataInputStream.readShort();
      //                     final short short14 = dataInputStream.readShort();
      //                     if (short12 == this.tableId) {
      //                         this.pnlGame.getPlayingPanel().getGameBoard().getModel().updateUserRank(utf15, short13, short14);
      //                         if (utf15.equals(this.username)) {
      //                             this.pnlGame.getPlayingPanel().repaint();
      //                         }
      //                     }
      //                     final CFUserElement user4 = this.getUser(utf15);
      //                     if (user4 != null) {
      //                         user4.setRank(short14);
      //                         final CFTableElement table = this.pnlGame.getLobbyPanel().getTablePanel().findTable(user4.getTableId());
      //                         if (table != null) {
      //                             table.repaint();
      //                         }
      //                         final CFUserDialog userDialog2 = this.findUserDialog(utf15);
      //                         if (userDialog2 != null) {
      //                             userDialog2.repaint();
      //                         }
      //                     }
      //                 }
      //                 break;
      //             }

      //             case 101: {	// Receive full table
      //                 CFTablePanel tablePanel = this.pnlGame.getLobbyPanel().getTablePanel();
      //                 short tableId = dataInputStream.readShort();
      //                 byte status = dataInputStream.readByte();
      //                 boolean isRanked = dataInputStream.readByte() == 1;
      //                 boolean isPrivate = dataInputStream.readByte() == 1;
      //                 int numUserSlots = (dataInputStream.readByte() == 1) ? 8 : 4;
      //                 boolean allShipsAllowed = dataInputStream.readByte() == 1;
      //                 boolean allPowerupsAllowed = dataInputStream.readByte() == 1;
      //                 boolean isTeamTable = dataInputStream.readByte() == 1;
      //                 byte boardSize = dataInputStream.readByte();
      //                 boolean isBalancedTable = (dataInputStream.readByte() == 1);

      //                 String[] users = new String[numUserSlots];
      //                 for (int i=0; i < numUserSlots; i++) {
      //                   users[i] = dataInputStream.readUTF();
      //                 }

      //                 String[][] tableOptions = this.readTableOptions(dataInputStream);

      //                 CFTableElement table = tablePanel.findTable(tableId);
      //                 if (table == null) {
      //                   tablePanel.addTable(tableId, numUserSlots);
      //                   table = tablePanel.findTable(tableId);
      //                 }
      //                 table.setStatus(status);
      //                 table.setOptions(isRanked, isPrivate, allShipsAllowed, allPowerupsAllowed, isTeamTable, boardSize, isBalancedTable, tableOptions);
      //                 for (int i=0; i < numUserSlots; i++) {
      //                 byte slot = (byte)i;
      //                 String username = users[i];
      //                   if (username.length() > 0) {
      //                     table.addUser(username, slot);
      //                     this.setTableForUser(username, tableId);
      //                         if (username.equals(this.username)){
      //                           String tablePassword = dataInputStream.readUTF();
      //                             this.setInTable(tableId, slot, tablePassword);
      //                             this.pnlGame.getPlayingPanel().repaint();
      //                         }
      //                   }
      //                 }
      //                 break;
      //             }

      //             }
      //             case 103: {
      //                 final CFPrivateTableDialog privateTableDialog = this.findPrivateTableDialog();
      //                 privateTableDialog.setStatus("Incorrect password.");
      //             }
      //         }
      //     }
      //     catch (Exception ex) {
      //         ex.printStackTrace();
      //     }
      // }
    }
  }

  addRoom(packet) {
    // create a new room
    const roomId = packet.roomId;
    const status = packet.status;
    const isRanked = packet.isRanked;
    const isPrivate = packet.isPrivate;
    const isBigRoom = packet.isBigRoom;
    const allShipsAllowed = packet.allShipsAllowed;
    const allPowerupsAllowed = packet.allPowerupsAllowed;
    const isTeamRoom = packet.isTeamRoom;
    const boardSize = packet.boardSize;
    const isBalancedRoom = packet.isBalancedRoom;
    const roomUsers = packet.roomUsers;
    const numSlots = packet.numSlots;
    const password = packet.password;

    // create a room
    // TODO - also create an instance of a game?
    // games should only be created when a user joins a room
    this.gamePanel.lobbyPanel.roomListPanel.addRoom(
      roomId,
      status,
      isRanked,
      isPrivate,
      isBigRoom,
      allShipsAllowed,
      allPowerupsAllowed,
      isTeamRoom,
      boardSize,
      isBalancedRoom,
      roomUsers,
      numSlots,
      password
    );
  }

  handleJoinRoom(roomId) {
    // add the user to the room
    const room = this.clientRoomManager.getRoomById(roomId);
    const password = room.isPrivate ? window.prompt("Room password") : "";
    if (password !== null) this.network.joinRoom(roomId, password);
  }

  handleLeaveRoom() {
    // send a network packet to leave the room
    // wait for a server response to actually leave the room
    // handled in GameNetLogic for the "leaveRoom" packet
    this.network.leaveRoom();

    // TODO - should this be set in the clientroommanager
    // this.clientRoomManager.removeUserFromRoom(userId);

    // show the lobby will be called from the game panel
    // this.gamePanel.showLobby();
  }
}

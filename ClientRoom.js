export class ClientRoom {
  constructor(clientRoomManager, roomPacket) {
    this.clientRoomManager = clientRoomManager;
    this.clientUserManager = clientRoomManager.gameNetLogic.clientUserManager;
    this.userIds = roomPacket.userIds;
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
    this.text = undefined;

    this.countdown = undefined;
    this.options = undefined;

    // set that each of the users listed in the userIds array is in the room
    // I expect that we receive userInfo packets before creating the user for the room
    // if there is no user, we may need to make a 'partial user' set the slot, and then update
    // the user's info when we receive a userInfo
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] != null) {
        const user = this.clientUserManager.users.get(roomPacket.userIds[i]);
        user.joinRoom(this.roomId, i, 1, roomPacket.teams?.[i] ?? 0);
        user.wins = roomPacket.wins?.[i] ?? 0;
        user.kills = roomPacket.kills?.[i] ?? 0;
      }
    }

    this.status = roomPacket.status ?? "idle";

    // used to check if the room sholud be removed after a render
    this.shouldRemove = false;
  }

  setRoomIndex(index) {
    this.joinRoomButton.textContent = "Join Room " + index;
  }

  toHtml() {
    // specify how to represent the room as an HTML element
    // draw a 'join' button
    // draw a table size below the joint button
    // set the users in each of the slots
    // 4 slots for a small table
    // 8 slots for a large table

    // table of either 2x3 or 2x5 to show the slots
    // get the room index
    const joinRoomButton = document.createElement("button");
    this.joinRoomButton = joinRoomButton;
    this.setRoomIndex(this.clientRoomManager.roomIndex(this.roomId));
    joinRoomButton.className = "joinRoomButton";
    joinRoomButton.onclick = () =>
      this.clientRoomManager.gameNetLogic.handleJoinRoom(this.roomId);

    const roomElementDiv = document.createElement("div");
    roomElementDiv.className = "roomElement";
    roomElementDiv.id = this.roomId;

    const roomTable = document.createElement("table");
    roomTable.className = "roomElementTable";
    const size = ["", "Small", "Medium", "Large"][this.boardSize] ?? "Large";
    for (let slot = 0; slot < this.numSlots; slot += 2) {
      const row = roomTable.insertRow();
      const label = row.insertCell();
      if (slot === 0) label.append(joinRoomButton);
      if (slot === 2) label.textContent = [
        size, this.isTeamRoom && "Teams", this.isPrivate && "Private",
      ].filter(Boolean).join(" · ");
      for (const index of [slot, slot + 1]) {
        const cell = row.insertCell();
        cell.id = this.roomId + "-slot" + index;
        cell.textContent = this.clientUserManager.getUsername(this.userIds[index]);
        if (this.userIds[index] != null) cell.style.backgroundColor = "#FFFF00";
      }
    }

    roomElementDiv.appendChild(roomTable);
    return roomElementDiv;
  }

  getOptionBool(s) {
    return this.getOption(s) != null;
  }

  setOptions(
    bRanked,
    bPrivate,
    bAllShipsAllowed,
    bAllPowerupsAllowed,
    isTeamRoom,
    boardSize,
    bBalancedTeams,
    options,
  ) {
    this.bRanked = bRanked;
    this.bPrivate = bPrivate;
    this.isTeamRoom = isTeamRoom;
    this.boardSize = boardSize;
    this.bAllShipsAllowed = bAllShipsAllowed;
    this.bAllPowerupsAllowed = bAllPowerupsAllowed;
    this.bBalancedTeams = bBalancedTeams;
    this.options = options;
  }

  getOption(s) {
    if (this.options != null) {
      for (let i = 0; i < this.options.length; ++i) {
        if (this.options[i][0] == s) {
          return this.options[i][1];
        }
      }
    }
    return null;
  }

  addUser(userId, slot) {
    // TODO - check if the slot is empty?
    this.userIds[slot] = userId;
  }

  // remove the user from the room
  removeUser(userId) {
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] == userId) {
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

  getSlot(userId) {
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] == userId) {
        return i;
      }
    }
    return null;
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

  resetPowerups() {
    for (let i = 0; i < this.userIds.length; i++) {
      if (this.userIds[i] != null) {
        const user = this.clientUserManager.users.get(this.userIds[i]);
        user.resetPowerups();
      }
    }
  }

  // TODO - may be able to remove this
  // TODO - want to use the ClientRoomManager / ClientUserManager for this now
  // setUsers(gamePacket) {
  //   // do this when a user joins a room, don't wait until game start

  //   // have the roomId from the game packet
  //   const room = this.gameNetLogic.clientRoomManager.getRoomById(
  //     gamePacket.roomId
  //   );

  //   for (let i = 0; i < room.numUsers(); i++) {
  //     const userId = room.userIds[i];
  //     const user = this.gameNetLogic.clientUserManager.users.get(userId);

  //     const slot = room.getSlot(userId);

  //     const gameOver = false;

  //     if (userId != this.gameNetLogic.userId) {
  //       // use ClientUserManager settings for this info
  //       this.setUser(
  //         user,
  //         user.teamId,
  //         // user.icons,
  //         // this.logic.getUser(userName).getIcons(),
  //         slot,
  //         gameOver
  //       );
  //       if (gameOver == false) {
  //       }
  //     } else {
  //       this.slot = slot;
  //       this.color = this.colors.colors[slot][0];
  //       this.teamId = user.teamId;
  //     }
  //   }
  //   this.refreshUserBar = true;
  // }

  // // draw the user info block
  // // TODO - see about setting the clientUser of the userState
  // // to a ClientUser object
  // setUser(clientUser, teamId, slot, gameOver) {
  //   // let userState = this.userStates[this.translateSlot(slot)];
  //   let userState = this.userStates[slot];
  //   userState.reset();
  //   userState.resetPowerups();
  //   // sets the username and the slot/colors
  //   userState.setState(clientUser, slot);
  //   // done in the setState function
  //   // userState.clientUser = clientUser;
  //   // userState.rank = rank;
  //   // userState.icons = icons;

  //   userState.teamId = teamId;
  //   userState.numPowerups = 0;
  //   userState.gameOver = gameOver;
  //   userState.isEmpty = false;
  //   this.refreshUserBar = true;
  //   this.setSlot(slot);
  // }
}

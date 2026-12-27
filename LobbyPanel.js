import { MAX_PASSWORD } from "./Protocol.js";
import { ChatPanel } from "./ChatPanel.js";
import { RoomListPanel } from "./RoomListPanel.js";
import { UserListPanel } from "./UserListPanel.js";

export class LobbyPanel {
  roomListPanel;
  userListPanel;
  chatPanel;
  gameNetLogic;
  gamePanel;

  constructor(gamePanel) {
    this.gamePanel = gamePanel;
    this.gameNetLogic = gamePanel.gameNetLogic;
    this.roomListPanel = new RoomListPanel(gamePanel);
    this.userListPanel = new UserListPanel(gamePanel);
    this.chatPanel = new ChatPanel(this.gamePanel);
  }

  updateUser(user) {
    this.userListPanel.update(user);
    if (user.roomId == null) return;
    const room = this.gameNetLogic.clientRoomManager.getRoomById(user.roomId);
    if (room) this.roomListPanel.updateSlot(room, user.slot);
  }

  updateMembership(user, room, slot) {
    this.userListPanel.update(user);
    this.roomListPanel.updateSlot(room, slot);
  }

  refreshRoomNumbers(room, index) {
    for (const id of room.userIds) {
      const user = this.gameNetLogic.clientUserManager.users.get(id);
      if (user) this.userListPanel.update(user, index);
    }
  }

  addRoom(room) {
    const index = this.gameNetLogic.clientRoomManager.roomIndex(room.roomId);
    this.roomListPanel.add(room, index);
    this.refreshRoomNumbers(room, index);
  }

  removeRoom(roomId, index) {
    this.roomListPanel.remove(roomId, index);
    const rooms = this.gameNetLogic.clientRoomManager.rooms;
    for (let i = index; i < rooms.length; i++) this.refreshRoomNumbers(rooms[i], i);
  }

  joinRoom(room) {
    const password = room.isPrivate ? window.prompt("Room password") : "";
    if (password !== null) this.gameNetLogic.network.joinRoom(room.roomId, password);
  }

  showPasswordError() {
    window.alert("Incorrect room password");
  }

  showStats({ rounds, wins, kills }) {
    this.stats.textContent = `Session · ${rounds} rounds · ${wins} wins · ${kills} kills`;
  }

  userAreaHtml() {
    const userArea = document.createElement("div");
    const usernameText = document.createElement("p");
    usernameText.id = "loggedInUsername";
    usernameText.innerText = `User: ${this.gameNetLogic.username}`;
    usernameText.className = "lobbyText";

    this.stats = document.createElement("p");
    this.showStats(this.gameNetLogic.session);
    userArea.append(usernameText, this.stats);

    // make some buttons
    const instructionsButton = document.createElement("button");
    instructionsButton.innerText = "Instructions & Tips";
    instructionsButton.className = "lobbyButton";


    const signupButton = document.createElement("button");
    signupButton.innerText = "Sign Up!";
    signupButton.className = "lobbyButton";


    const missionsButton = document.createElement("button");
    missionsButton.innerText = "Missions";
    missionsButton.className = "lobbyButton";


    const clansButton = document.createElement("button");
    clansButton.innerText = "Clans";
    clansButton.className = "lobbyButton";


    const logoutButton = document.createElement("button");
    logoutButton.innerText = "Logout";
    logoutButton.onclick = () => this.gameNetLogic.logout();
    logoutButton.className = "lobbyButton";


    const buttonTable = document.createElement("table");
    const firstRow = document.createElement("tr");
    const firstButton = document.createElement("th");
    firstButton.colSpan = 2;
    firstButton.appendChild(instructionsButton);
    firstRow.appendChild(firstButton);
    buttonTable.appendChild(firstRow);

    const secondRow = document.createElement("tr");
    const secondButton = document.createElement("th");
    const thirdButton = document.createElement("th");
    secondButton.appendChild(missionsButton);
    thirdButton.appendChild(clansButton);
    secondRow.appendChild(secondButton);
    secondRow.appendChild(thirdButton);
    buttonTable.appendChild(secondRow);

    const thirdRow = document.createElement("tr");
    const fourthButton = document.createElement("th");
    const fifthButton = document.createElement("th");
    fourthButton.appendChild(signupButton);
    fifthButton.appendChild(logoutButton);
    thirdRow.appendChild(fourthButton);
    thirdRow.appendChild(fifthButton);
    buttonTable.appendChild(thirdRow);

    userArea.appendChild(buttonTable);

    return userArea;
  }

  createRoomButtonsDiv() {
    const createRoomButtonsDiv = document.createElement("div");

    const createRoomButton = document.createElement("button");
    createRoomButton.innerText = "Create Room";
    createRoomButton.className = "lobbyButton";
    // create a room with default options
    createRoomButton.onclick = () => this.gameNetLogic.network.createRoom();

    const createRoomOptionsButton = document.createElement("button");
    createRoomOptionsButton.innerText = "Create Room Options";
    createRoomOptionsButton.className = "lobbyButton";

    const dialog = document.createElement("dialog");
    dialog.className = "roomOptions";
    dialog.innerHTML = `
      <form method="dialog">
        <h2>Create a room</h2>
        <label>Players <select name="players"><option>4</option><option>8</option></select></label>
        <label>Board size <select name="size">
          <option value="1">Small</option><option value="2">Medium</option>
          <option value="3" selected>Large</option>
        </select></label>
        <label>Mode <select name="mode">
          <option value="solo">Free for all</option><option value="teams">Teams</option>
          <option value="balanced">Balanced teams</option>
        </select></label>
        <label>Room password (optional) <input name="password" maxlength="${MAX_PASSWORD}" type="password" autocomplete="new-password"></label>
        <div><button value="create">Create</button> <button value="cancel">Cancel</button></div>
      </form>`;
    createRoomOptionsButton.onclick = () => dialog.showModal();
    const form = dialog.querySelector("form");
    form.onsubmit = (event) => {
      if (event.submitter?.value !== "cancel") {
        const {password, players, mode, size} = form.elements;
        this.gameNetLogic.network.createRoom(password.value, false, players.value === "8",
          mode.value !== "solo", Number(size.value), mode.value === "balanced");
      }
      form.reset();
    };
    createRoomButtonsDiv.append(createRoomButton, createRoomOptionsButton, dialog);
    return createRoomButtonsDiv;
  }

  toHtml() {
    const lobbyPanelDiv = document.createElement("div");
    lobbyPanelDiv.className = "lobbyDiv";
    lobbyPanelDiv.id = "lobbyPanelDiv";

    lobbyPanelDiv.style.display = "grid";

    const leftDiv = document.createElement("div");
    const rightDiv = document.createElement("div");

    leftDiv.appendChild(this.userAreaHtml());

    // add the user panel to the left side of the lobby
    leftDiv.appendChild(this.userListPanel.toHtml());

    rightDiv.appendChild(this.createRoomButtonsDiv());

    rightDiv.appendChild(this.roomListPanel.toHtml());
    rightDiv.appendChild(this.chatPanel.toHtml());

    lobbyPanelDiv.appendChild(leftDiv);
    lobbyPanelDiv.appendChild(rightDiv);

    return lobbyPanelDiv;
  }
}

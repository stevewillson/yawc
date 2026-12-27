import { ChatPanel } from "./ChatPanel.js";
import { Game } from "./Game.js";

export class RoomPanel {
  constructor(gamePanel) {
    this.gamePanel = gamePanel;
  }

  toHtml() {
    const roomPanelDiv = document.createElement("div");

    // make 3 divs (one for each column)
    const leftDiv = document.createElement("div");
    const centerDiv = document.createElement("div");
    const rightDiv = document.createElement("div");

    roomPanelDiv.className = "roomDiv";
    roomPanelDiv.id = "roomPanelDiv";

    roomPanelDiv.style.display = "grid";
    centerDiv.className = "playfield";

    leftDiv.appendChild(this.userAreaHtml());
    this.roomChatPanel = new ChatPanel(this.gamePanel, true);
    leftDiv.appendChild(this.roomChatPanel.toHtml());

    const gameCanvas = document.createElement("canvas");
    gameCanvas.id = "GameCanvas";
    gameCanvas.style.margin = 0;
    gameCanvas.style.padding = 0;

    const userStatusBar = document.createElement("canvas");
    userStatusBar.id = "UserStatusCanvas";
    userStatusBar.style.margin = 0;
    userStatusBar.style.padding = 0;
    // set the width and the height here

    centerDiv.appendChild(userStatusBar);
    centerDiv.appendChild(gameCanvas);
    centerDiv.style.display = "grid";
    centerDiv.style.justifyItems = "center";

    // left div will contain another canvas
    const otherStatusBar = document.createElement("canvas");
    otherStatusBar.id = "OtherStatusCanvas";
    otherStatusBar.style.margin = 0;
    otherStatusBar.style.padding = 0;

    rightDiv.appendChild(otherStatusBar);
    rightDiv.style.display = "grid";
    rightDiv.style.alignItems = "top";

    roomPanelDiv.appendChild(leftDiv);
    roomPanelDiv.appendChild(centerDiv);
    roomPanelDiv.appendChild(rightDiv);

    this.gameCanvas = gameCanvas;
    this.userStatusCanvas = userStatusBar;
    this.otherStatusCanvas = otherStatusBar;
    document.body.style.margin = "0";
    document.body.style.padding = "0";
    this.game = new Game(this.gamePanel.gameNetLogic);

    return roomPanelDiv;
  }

  userAreaHtml() {
    const userArea = document.createElement("div");
    const usernameText = document.createElement("p");
    usernameText.id = "roomUsername";
    usernameText.innerText = `User: ${this.gamePanel.gameNetLogic.username}`;
    usernameText.className = "roomText";

    userArea.appendChild(usernameText);


    const startGameButton = document.createElement("button");
    startGameButton.innerText = "Start Game";
    startGameButton.className = "roomButton";

    const user = this.gamePanel.gameNetLogic.clientUserManager.users.get(
      this.gamePanel.gameNetLogic.userId
    );

    startGameButton.onclick = () =>
      this.gamePanel.gameNetLogic.network.startGame(user.roomId);

    const toggleSoundButton = document.createElement("button");
    const effects = this.gamePanel.gameNetLogic.effects;
    toggleSoundButton.id = "toggleSoundButton";
    toggleSoundButton.className = "roomButton";
    const sync = () => {
      toggleSoundButton.textContent = effects.muted ? "Sound on" : "Mute";
    };
    sync();
    toggleSoundButton.onclick = () => {
      effects.unlock();
      effects.muted = !effects.muted;
      effects.save();
      sync();
    };
    const volume = document.createElement("input");
    volume.type = "range";
    volume.setAttribute("aria-label", "Effects volume");
    volume.value = String(effects.volume * 100);
    volume.oninput = () => {
      effects.unlock();
      effects.volume = Number(volume.value) / 100;
      effects.save();
    };
    const label = document.createElement("label");
    const reduced = document.createElement("input");
    reduced.type = "checkbox";
    reduced.checked = effects.reduced;
    reduced.onchange = () => {
      effects.reduced = reduced.checked;
      effects.save();
    };
    label.append(reduced, "Fewer effects");

    const instructionsButton = document.createElement("button");
    instructionsButton.innerText = "Instructions & Tips";
    instructionsButton.className = "roomButton";


    const leaveRoomButton = document.createElement("button");
    leaveRoomButton.innerText = "Leave Room";
    leaveRoomButton.className = "roomButton";

    leaveRoomButton.onclick = () =>
      this.gamePanel.gameNetLogic.handleLeaveRoom();

    const room = this.gamePanel.gameNetLogic.clientRoomManager.getRoomById(user.roomId);
    if (room.isTeamRoom) {
      const team = document.createElement("select");
      team.setAttribute("aria-label", "Your team");
      team.add(new Option("Gold Team", "1"));
      team.add(new Option("Blue Team", "2"));
      team.value = String(user.teamId);
      team.onchange = () => this.gamePanel.gameNetLogic.network.changeTeams(Number(team.value));
      this.teamSelect = team;
      userArea.appendChild(team);
    }
    userArea.appendChild(startGameButton);
    userArea.append(toggleSoundButton, volume, label);
    const layout = document.createElement("select");
    layout.setAttribute("aria-label", "Controls");
    layout.add(new Option("Arrows · D special", "classic"));
    layout.add(new Option("WAD · E special", "alternate"));
    layout.value = effects.alternate ? "alternate" : "classic";
    layout.onchange = () => {
      this.game.releaseControls();
      effects.alternate = layout.value === "alternate";
      effects.save();
      layout.blur();
    };
    userArea.append(layout, instructionsButton);
    userArea.appendChild(leaveRoomButton);

    return userArea;
  }

  setTeamEnabled(enabled) {
    if (this.teamSelect) this.teamSelect.disabled = !enabled;
  }

  setTeam(teamId) {
    if (this.teamSelect) this.teamSelect.value = String(teamId);
  }
}

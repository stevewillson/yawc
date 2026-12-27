import { GameNetLogic } from "./GameNetLogic.js";
import { LobbyPanel } from "./LobbyPanel.js";
import { LoginPanel } from "./LoginPanel.js";
import { RoomPanel } from "./RoomPanel.js";

/** Keep the lobby mounted during a game so chat and scroll position survive. */
export class GamePanel {
  constructor() {
    this.gameNetLogic = new GameNetLogic(this);
    this.loginPanel = new LoginPanel(this);
    this.login = this.loginPanel.toHtml();
    document.body.append(this.login);
    this.showLogin();
  }

  connection(label) {
    document.getElementById("connection").textContent = label;
  }

  show(panel) {
    for (const element of [this.login, this.lobby, this.room]) {
      if (element) element.hidden = element !== panel;
    }
  }

  closeRoom() {
    this.roomPanel?.game?.stop();
    this.room?.remove();
    this.room = this.roomPanel = null;
  }

  showLogin() {
    this.closeRoom();
    this.lobby?.remove();
    this.lobby = this.lobbyPanel = null;
    this.show(this.login);
  }

  showLobby() {
    this.closeRoom();
    if (!this.lobby) {
      this.lobbyPanel = new LobbyPanel(this);
      this.lobby = this.lobbyPanel.toHtml();
      document.body.append(this.lobby);
    }
    this.show(this.lobby);
  }

  showRoom() {
    if (!this.room) {
      this.roomPanel = new RoomPanel(this);
      this.room = this.roomPanel.toHtml();
      document.body.append(this.room);
    }
    this.show(this.room);
  }
}

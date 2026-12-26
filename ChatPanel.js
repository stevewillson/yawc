import { MAX_MESSAGE } from "./Protocol.js";
export class ChatPanel {
  constructor(gamePanel, inRoom = false) {
    this.inRoom = inRoom;
    this.logic = gamePanel.gameNetLogic;
  }

  toHtml() {
    const panel = document.createElement("div");
    panel.className = "lobbyPanel";
    panel.id = this.inRoom ? "roomChatPanel" : "chatPanelDiv";
    this.area = document.createElement("div");
    this.area.id = this.inRoom ? "roomMessages" : "chatArea";
    this.area.className = "chatArea";
    this.area.setAttribute("role", "log");
    const input = document.createElement("input");
    input.placeholder = this.inRoom ? "Message the room" : "Message the lobby";
    input.setAttribute(
      "aria-label",
      this.inRoom ? "Room message" : "Lobby message",
    );
    input.maxLength = MAX_MESSAGE;
    input.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      const message = input.value.trim();
      if (!message) return;
      if (this.inRoom) {
        this.logic.network.sendRoomMessage(this.logic.userId, message);
      } else if (message === "/help") {
        this.append(
          "Help",
          "Press Enter to send a lobby message. Select a table to join a game.",
        );
      } else {
        this.logic.network.sendLobbyMessage(this.logic.userId, message);
      }
      input.value = "";
    };
    panel.append(this.area, input);
    if (this.inRoom) return panel;
    this.append(
      "Welcome",
      "Select a table to join a game. Type /help for chat instructions.",
    );
    this.append(
      "Guest play",
      "There are no permanent accounts or ranked games.",
    );
    return panel;
  }

  append(name, message) {
    const line = document.createElement("div");
    line.textContent = name + ": " + message;
    this.area.append(line);
    if (this.area.childElementCount > 100) this.area.firstElementChild.remove();
    this.area.scrollTop = this.area.scrollHeight;
  }
}

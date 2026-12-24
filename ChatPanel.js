export class ChatPanel {
  constructor(gamePanel) {
    this.logic = gamePanel.gameNetLogic;
  }

  toHtml() {
    const panel = document.createElement("div");
    panel.className = "lobbyPanel";
    panel.id = "chatPanelDiv";
    this.area = document.createElement("div");
    this.area.id = "chatArea";
    this.area.className = "chatArea";
    this.area.setAttribute("role", "log");
    const input = document.createElement("input");
    input.placeholder = "Message the lobby";
    input.setAttribute("aria-label", "Lobby message");
    input.maxLength = 500;
    input.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      const message = input.value.trim();
      if (!message) return;
      if (message === "/help") {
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

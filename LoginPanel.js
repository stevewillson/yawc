import { MAX_USERNAME } from "./Protocol.js";
import { GameSettings } from "./GameSettings.js";

export class LoginPanel {
  constructor(gamePanel) {
    this.gamePanel = gamePanel;
  }

  setStatus(message, pending = false) {
    this.status.textContent = message;
    this.button.disabled = pending;
    if (!pending) this.username.focus();
  }

  toHtml() {
    document.body.style.display = "grid";

    const loginDiv = document.createElement("div");
    loginDiv.className = "loginPanelDiv";
    loginDiv.id = "loginPanelDiv";

    const wormholeGraphic = document.createElement("img");
    wormholeGraphic.src = "./images/leftbanner.gif";
    loginDiv.appendChild(wormholeGraphic);

    const usernameLabel = document.createElement("label");
    usernameLabel.innerText = "Username:";
    loginDiv.appendChild(usernameLabel);

    const usernameField = document.createElement("input");
    usernameField.name = "username";
    usernameField.id = "username";
    usernameField.type = "text";
    usernameField.maxLength = MAX_USERNAME;
    loginDiv.appendChild(usernameField);

    usernameLabel.htmlFor = usernameField.id;
    this.username = usernameField;
    usernameField.onkeydown = (event) => {
      if (event.key === "Enter" && !event.isComposing) this.button.click();
    };

    const loginButton = document.createElement("button");
    loginButton.className = "loginButton";
    loginButton.innerText = "Login";
    loginButton.id = "submit";
    loginButton.type = "submit";
    loginButton.onclick = () => this.processLogin();

    this.button = loginButton;
    this.status = document.createElement("div");
    this.status.setAttribute("role", "status");
    loginDiv.append(loginButton, this.status);
    const settings = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Server settings";
    const label = document.createElement("label");
    label.textContent = "WebSocket address ";
    this.address = document.createElement("input");
    this.address.id = "serverAddress";
    this.address.type = "url";
    this.address.size = 38;
    this.address.placeholder = GameSettings.socketUrl(window.location);
    this.address.value = this.serverAddress ?? "";
    label.appendChild(this.address);
    settings.append(summary, label);
    loginDiv.appendChild(settings);
    return loginDiv;
  }

  processLogin() {
    const name = this.username.value.trim();
    if (!name) return this.setStatus("Enter a username");
    this.setStatus("Connecting…", true);
    this.serverAddress = this.address.value.trim();
    this.gamePanel.gameNetLogic.login(name, this.serverAddress);
  }
}

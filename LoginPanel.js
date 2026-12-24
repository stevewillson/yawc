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
    return loginDiv;
  }

  processLogin() {
    const name = this.username.value.trim();
    if (!name) return this.setStatus("Enter a username");
    this.setStatus("Connecting…", true);
    this.gamePanel.gameNetLogic.login(name);
  }
}

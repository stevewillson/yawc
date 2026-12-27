import { MAX_MESSAGE } from "./Protocol.js";

/** Keep one row per user ID, in arrival order, for the current lobby. */
export class UserListPanel {
  rows = new Map();

  constructor(gamePanel) {
    this.logic = gamePanel.gameNetLogic;
  }

  toHtml() {
    this.rows.clear();
    const panel = document.createElement("div");
    panel.className = panel.id = "userListPanelDiv";
    this.table = document.createElement("table");
    this.table.className = this.table.id = "userListPanelTable";
    const header = this.table.insertRow();
    header.className = "userElementHeader";
    for (const title of ["Clan", "User", "Room", "Rank"]) {
      const cell = document.createElement("th");
      cell.textContent = title;
      header.append(cell);
    }
    this.dialog = document.createElement("dialog");
    this.dialog.className = "roomOptions";
    panel.append(this.table, this.dialog);
    for (const user of this.logic.clientUserManager.users.values()) this.update(user);
    return panel;
  }

  profile(user) {
    const title = document.createElement("h2");
    title.textContent = user.username;
    const info = document.createElement("p");
    info.textContent = user.roomId == null ? "In lobby" :
      `Current room · ${user.wins} wins · ${user.kills} kills`;
    const form = document.createElement("form");
    const message = document.createElement("input");
    message.placeholder = "Private message";
    message.maxLength = MAX_MESSAGE;
    message.required = true;
    const send = document.createElement("button");
    send.textContent = "Send privately";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.onclick = () => this.dialog.close();
    if (user.userId !== this.logic.userId) form.append(message, send);
    form.append(close);
    form.onsubmit = event => {
      event.preventDefault();
      if (this.logic.clientUserManager.users.get(user.userId) !== user) {
        info.textContent = "Player has left.";
        return;
      }
      if (!message.value.trim()) return;
      this.logic.network.sendPrivateMessage(message.value.trim(), user.userId);
      this.dialog.close();
    };
    this.dialog.replaceChildren(title, info, form);
    this.dialog.showModal();
  }

  update(user, index = this.logic.clientRoomManager.roomIndex(user.roomId)) {
    if (!this.table) return;
    let row = this.rows.get(user.userId);
    if (!row) {
      row = this.table.insertRow();
      row.className = "userElementRow";
      row.id = user.userId;
      for (let i = 0; i < 4; i++) row.insertCell();
      const profile = document.createElement("button");
      profile.className = "profile";
      profile.onclick = () => this.profile(user);
      row.cells[1].append(profile);
      this.rows.set(user.userId, row);
    }
    const values = [user.clan, user.username, index < 0 ? "-" : index, user.rank];
    values.forEach((value, i) => {
      const text = String(value ?? "");
      const target = row.cells[i].firstElementChild ?? row.cells[i];
      if (target.textContent !== text) target.textContent = text;
    });
  }

  remove(userId) {
    this.rows.get(userId)?.remove();
    this.rows.delete(userId);
  }
}

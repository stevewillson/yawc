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
    panel.append(this.table);
    for (const user of this.logic.clientUserManager.users.values()) this.update(user);
    return panel;
  }

  update(user, index = this.logic.clientRoomManager.roomIndex(user.roomId)) {
    if (!this.table) return;
    let row = this.rows.get(user.userId);
    if (!row) {
      row = this.table.insertRow();
      row.className = "userElementRow";
      row.id = user.userId;
      for (let i = 0; i < 4; i++) row.insertCell();
      this.rows.set(user.userId, row);
    }
    const values = [user.clan, user.username, index < 0 ? "-" : index, user.rank];
    values.forEach((value, i) => {
      const text = String(value ?? "");
      if (row.cells[i].textContent !== text) row.cells[i].textContent = text;
    });
  }

  remove(userId) {
    this.rows.get(userId)?.remove();
    this.rows.delete(userId);
  }
}

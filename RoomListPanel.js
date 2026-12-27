/** Room IDs are stable. Only the displayed number changes after a deletion. */
export class RoomListPanel {
  entries = new Map();

  constructor(gamePanel) {
    this.logic = gamePanel.gameNetLogic;
  }

  toHtml() {
    this.entries.clear();
    this.list = document.createElement("div");
    this.list.className = "lobbyPanel";
    this.list.id = "roomListPanelDiv";
    this.logic.clientRoomManager.rooms.forEach((room, index) => this.add(room, index));
    return this.list;
  }

  add(room, index) {
    if (!this.list || this.entries.has(room.roomId)) return;
    const element = document.createElement("div");
    element.className = "roomElement";
    element.id = room.roomId;
    const table = document.createElement("table");
    table.className = "roomElementTable";
    const button = document.createElement("button");
    button.className = "joinRoomButton";
    button.textContent = "Join Room " + index;
    button.onclick = () => this.logic.handleJoinRoom(room.roomId);

    const cells = [];
    this.entries.set(room.roomId, { element, button, cells });
    const size = ["", "Small", "Medium", "Large"][room.boardSize] ?? "Large";
    for (let slot = 0; slot < room.numSlots; slot += 2) {
      const row = table.insertRow();
      const label = row.insertCell();
      if (slot === 0) label.append(button);
      if (slot === 2) label.textContent = [
        size, room.isTeamRoom && "Teams", room.isPrivate && "Private",
      ].filter(Boolean).join(" · ");
      for (const index of [slot, slot + 1]) {
        const cell = row.insertCell();
        cell.id = room.roomId + "-slot" + index;
        cells.push(cell);
        this.updateSlot(room, index);
      }
    }
    element.append(table);
    this.list.append(element);
  }

  updateSlot(room, slot) {
    const cell = this.entries.get(room.roomId)?.cells[slot];
    if (!cell) return;
    const user = this.logic.clientUserManager.users.get(room.userIds[slot]);
    const name = user?.username ?? "Open Slot";
    if (cell.textContent !== name) cell.textContent = name;
    // A profile refresh can change a name without changing occupancy.
    if (Boolean(cell.style.backgroundColor) !== Boolean(user)) {
      cell.style.backgroundColor = user ? "#FFFF00" : "";
    }
  }

  remove(roomId, index) {
    this.entries.get(roomId)?.element.remove();
    this.entries.delete(roomId);
    const rooms = this.logic.clientRoomManager.rooms;
    for (let i = index; i < rooms.length; i++) {
      const entry = this.entries.get(rooms[i].roomId);
      if (entry) entry.button.textContent = "Join Room " + i;
    }
  }
}

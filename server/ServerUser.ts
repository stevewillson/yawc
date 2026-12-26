export class ServerUser {
  username;
  slot: number | null;
  clientId;
  userId;
  teamId;
  rank;
  clan;
  shipType;
  roomId: string | null;
  icons;
  isAlive;

  constructor(clientId: string, username: string) {
    this.username = username;
    this.icons = [];
    this.roomId = null;
    this.slot = null;
    this.userId = crypto.randomUUID();
    this.teamId = 0;
    this.isAlive = true;
    this.clientId = clientId;

    // Set some placeholder values that we aren't really using yet.
    this.rank = 0;
    this.clan = "--";
    this.icons.push("small-platinumWeapons.gif");
    this.shipType = 1;
  }

  // Keep round bookkeeping out of the public userInfo packet.
  #inventory: number[] = [];
  #shots = new Map<number, number>();
  #redirects = new Map<number, number>();

  resetInventory() {
    this.#inventory = [];
    this.#shots.clear();
    this.#redirects.clear();
  }

  updateInventory(items: number[]) {
    // Pickups append to the stack. Only a launch can remove a stored item.
    if (this.#inventory.some((type, i) => type !== items[i])) return false;
    this.#inventory = items;
    return true;
  }

  launch(id: number) {
    // Bullets live for 100 simulation ticks, with at most one launch per tick.
    if (!Number.isSafeInteger(id) || id < 0 || this.#shots.has(id) ||
        this.#shots.size >= 100) return;
    const type = this.#inventory.pop();
    if (type !== undefined) this.#shots.set(id, type);
  }

  discardShot(id: number) {
    this.#shots.delete(id);
  }

  receiveAttack(type: number, level: number) {
    // A nuke or each Ghost Pud can be knocked back through a portal.
    if (type !== 14 && type !== 18) return;
    const count = type === 18 ? 1 + level : 1;
    this.#redirects.set(type, (this.#redirects.get(type) ?? 0) + count);
  }

  consumeAttack(type: number, id?: number) {
    if (id !== undefined) {
      if (this.#shots.get(id) !== type) return false;
      return this.#shots.delete(id);
    }
    const count = this.#redirects.get(type) ?? 0;
    if (!count) return false;
    this.#redirects.set(type, count - 1);
    return true;
  }

  numIcons() {
    return this.icons.length;
  }
}

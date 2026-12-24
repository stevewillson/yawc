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

  numIcons() {
    return this.icons.length;
  }
}

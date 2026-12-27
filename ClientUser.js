import { isShipType } from "./ShipType.js";
import { ClientRoomManager } from "./ClientRoomManager.js";
import { SpriteColors } from "./SpriteColors.js";
import { WHUtil } from "./WHUtil.js";
import { UserSprite } from "./sprites/UserSprite.js";

/** A session's player identity, room membership and live sidebar state. */
export class ClientUser {
  constructor(gameNetLogic) {
    this.gameNetLogic = gameNetLogic;

    this.refresh = false;

    this.userId = null;
    this.username = null;

    this.wins = 0;
    this.kills = 0;

    this.portalSprite = null;

    this.colors = new SpriteColors();
    this.reset();
    this.userHeight = 60;

    this.roomId = null;
    this.rank = undefined;
    this.icons = undefined;
    this.clan = undefined;
    this.shipType = 1;

    this.gameOver = undefined;
    this.teamId = 0;
    this.offsetCycle = undefined;
    this.healthPercent = undefined;
    this.color = undefined;
    this.oldHealth = undefined;
    this.slot = null;
    this.userSprite = undefined;
  }

  /**
   * Join a room
   */
  joinRoom(roomId, slot, shipType, teamId) {
    this.fullReset();
    this.teamId = teamId;
    this.roomId = roomId;
    this.slot = slot;
    this.color = this.colors.colors[slot][0];
    this.shipType = isShipType(shipType) ? shipType : 0;
  }

  /**
   * Leave a room
   */
  leaveRoom() {
    this.fullReset();
    this.teamId = 0;
    this.roomId = null;

    this.slot = null;
    this.color = null;
  }

  getUserState() {
    let healthPercent = (100 * this.userSprite.health) /
      this.userSprite.MAX_HEALTH;
    const packet = {
      type: "userState",
      userId: this.userId,
      healthPercent,
      numPowerups: this.numPowerups,
      powerups: this.powerups,
      shipType: this.shipType,
      strDamagedByUser: this.strDamagedByUser,
      damagingPowerup: this.damagingPowerup,
      lostHealth: this.userSprite.lostHealth,
    };
    return packet;
  }

  fullReset() {
    this.wins = 0;
    this.kills = 0;
    this.reset();
  }

  reset() {
    this.numPowerups = 0;
    this.powerups = [null, null, null, null, null];

    this.healthPercent = 100;
    this.refresh = true;
    this.offsetCycle = 0;
    this.oldHealth = 100;
    this.gameOver = false;
    if (this.portalSprite != null) {
      this.portalSprite.killSelf();
      this.portalSprite = null;
    }
  }

  draw(context, width, height) {
    this.refresh = false;
    context.fillStyle = this.gameOver
      ? "gray"
      : this.offsetCycle >= 29
      ? "orange"
      : "black";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = this.color;
    context.strokeRect(0, 0, width, height);
    context.font = "12px Helvetica";
    context.fillStyle = "white";

    if (this.username != null) {
      context.fillText(
        this.username.length > 12
          ? this.username.substring(0, 11)
          : this.username,
        30,
        11,
      );
    }
    context.fillText(`wins: ${this.wins}`, 85, 24);
    context.fillText(`rank: ${this.rank != null ? this.rank : "n/a"}`, 30, 24);
    for (let i = 0; i < this.numPowerups; i++) {
      WHUtil.drawSmallPowerup(context, this.powerups[i], 34 + i * 21, 29);
    }
    let n3 = width - 10;
    let min = Math.min((n3 * this.healthPercent) / 100, n3);
    context.strokeStyle = this.color;
    context.fillStyle = this.color;
    context.strokeRect(5, height - 13, n3, 10);
    context.fillRect(5, height - 13, min, 10);
    let n4 = 15;
    let n5 = height / 2;
    if (this.offsetCycle > 0) {
      n4 += WHUtil.randInt(2);
      n5 += WHUtil.randInt(2);
      this.refresh = true;
    }
    let n6 = UserSprite.fighterData[this.shipType].shipScale;
    context.translate(n4, n5);

    const room = this.gameNetLogic.clientRoomManager.getRoomById(this.roomId);

    const polygon = UserSprite.previewPolygons[this.shipType];
    WHUtil.drawScaledPoly(context, polygon, n6);
    context.translate(-n4, -n5);
    if (this.teamId != 0 && room.isTeamRoom) {
      ClientUser.drawTeamShape(context, 1, 1, this.teamId);
    }
  }

  static drawTeamShape(context, x, y, teamNum) {
    if (teamNum == 1) {
      context.fillStyle = ClientRoomManager.TEAM_BG_COLORS[teamNum];
      context.fillRect(x, y, 8, 8);
      context.strokeStyle = ClientRoomManager.TEAM_COLORS[teamNum];
      context.strokeRect(x, y, 8, 8);
    } else {
      WHUtil.drawBoundCircle(
        context,
        x,
        y,
        10,
        ClientRoomManager.TEAM_COLORS[teamNum],
        ClientRoomManager.TEAM_BG_COLORS[teamNum],
      );
    }
  }


  /**
   * Read the information in a userState packet
   * and update the user
   * @param {*} packet
   */
  readState(packet) {
    this.refresh = true;
    this.oldHealth = this.healthPercent;
    this.healthPercent = packet.healthPercent;
    if (this.oldHealth > this.healthPercent) {
      this.offsetCycle = 30;
    }
    this.numPowerups = packet.numPowerups;
    for (let b = 0; b < this.numPowerups; b++) {
      this.powerups[b] = packet.powerups[b];
    }
    if (isShipType(packet.shipType)) this.shipType = packet.shipType;
  }

  isPlaying() {
    return !(
      this.gameOver ||
      this.portalSprite == null ||
      this.portalSprite.shouldRemoveSelf
    );
  }
}

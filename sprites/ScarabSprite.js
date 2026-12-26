import { RotationalPolygon } from "../RotationalPolygon.js";
import { PowerupSprite } from "./PowerupSprite.js";
import { Sprite } from "./Sprite.js";

export class ScarabSprite extends Sprite {
  static points = [
    [35, 18],
    [-26, 18],
    [-26, -18],
    [35, -18],
  ];
  static drawPoints = [
    [
      [20, -3],
      [29, -12],
      [35, -11],
      [40, -10],
      [48, -5],
      [40, -12],
      [35, -17],
      [29, -17],
      [15, -5],
      [15, 5],
      [29, 17],
      [35, 17],
      [40, 10],
      [48, 5],
      [40, 12],
      [35, 11],
      [29, 12],
      [20, 3],
    ],
    [
      [20, -4],
      [17, -11],
      [13, -15],
      [15, -30],
      [13, -15],
      [10, -16],
      [0, -18],
      [2, -28],
      [0, -18],
      [-20, -13],
      [-25, -10],
      [-23, -15],
      [-25, -10],
      [-27, 0],
      [-25, 10],
      [-23, 15],
      [-25, 10],
      [-20, 13],
      [0, 18],
      [2, 28],
      [0, 18],
      [10, 16],
      [13, 15],
      [15, 30],
      [13, 15],
      [17, 11],
      [20, 4],
    ],
  ];

  constructor(x, y, game, portalSprite) {
    super(x, y, game);
    this.init("scb", x, y, true);

    this.spriteType = 1;
    this.shapeType = 1;

    this.setHealth(20);
    this.damage = 5;

    this.powerupType = 13;

    this.rPoly = new RotationalPolygon(ScarabSprite.points);

    this.portalSprite = portalSprite;
    this.dRotate = 20.0;
    this.thrust = 0.3;
    this.maxThrust = 5.0;
    this.rDrawPoly = new Array(ScarabSprite.drawPoints.length);
    for (let i = 0; i < ScarabSprite.drawPoints.length; ++i) {
      this.rDrawPoly[i] = new RotationalPolygon(ScarabSprite.drawPoints[i]);
    }
    if (portalSprite != null) {
      this.trackingSprite = this.findClosestPowerup();
    } else {
      this.trackingSprite = undefined;
    }

    this.gotPowerup = undefined;
    this.storedSprite = undefined;
  }

  drawSelf(context) {
    if (this.gotPowerup) {
      this.storedSprite.drawSelf(context);
    }
    context.translate(this.x, this.y);
    context.strokeStyle = this.color;
    for (let i = 0; i < ScarabSprite.drawPoints.length; i++) {
      let polygon = this.rDrawPoly[i].polygon;
      polygon.drawPolygon(context);
    }
    context.translate(-this.x, -this.y);
  }

  behave() {
    super.behave();
    if (this.gotPowerup) {
      this.storedSprite.setLocation(this.x, this.y);
      if (this.portalSprite.shouldRemoveSelf) {
        this.killSelf(10, 5);
        return;
      }
      this.realTrack(this.portalSprite.x, this.portalSprite.y, false);
      if (this.distanceFrom(this.portalSprite) < 40) {
        this.game.addIncomingPowerup(
          this.portalSprite,
          this.storedSprite.powerupType,
          this.portalSprite.user.userId,
          0,
        );
        this.killSelf(5, 5);
      }
    } else {
      // Recheck ownership every tick. Another Scarab can claim the same
      // pickup earlier in the simulation step, before removal from the Map.
      if (!this.canCollect(this.trackingSprite) ||
          (this.spriteCycle % 50 === 0 && this.distanceFrom(this.trackingSprite) > 150)) {
        this.trackingSprite = this.findClosestPowerup();
      }
      if (!this.trackingSprite) {
        this.reverseTrack();
        return;
      }
      if (this.distanceFrom(this.trackingSprite) > 20) {
        this.realTrack(
          this.trackingSprite.x + this.trackingSprite.vx * 10,
          this.trackingSprite.y + this.trackingSprite.vy * 10,
          false,
        );
        return;
      }
      this.gotPowerup = true;
      this.storedSprite = this.trackingSprite;
      this.storedSprite.setLocation(this.x, this.y);
      this.storedSprite.shouldRemoveSelf = true;
    }
  }

  setCollided(collided) {
    super.setCollided(collided);
    if (this.shouldRemoveSelf) {
      if (this.gotPowerup) {
        this.storedSprite.spriteCycle = 0;
        this.storedSprite.indestructible = true;
        const rect = this.storedSprite.getShapeRect();
        rect.setLocation(this.x - rect.width / 2, this.y - rect.height / 2);
        this.storedSprite.shouldRemoveSelf = false;
        this.storedSprite.addSelf();
      }
      PowerupSprite.genPowerup(this.x, this.y, this.game).addSelf();
    }
  }

  canCollect(sprite) {
    return sprite instanceof PowerupSprite && sprite.powerupType > 6 &&
      !sprite.shouldRemoveSelf && !sprite.hasCollided &&
      this.game.badGuys.has(sprite.spriteId);
  }

  findClosestPowerup() {
    let nearest = null;
    let best = Infinity;
    for (const sprite of this.game.badGuys.values()) {
      if (!this.canCollect(sprite)) continue;
      const distance = this.distanceFrom(sprite);
      if (distance < best) {
        best = distance;
        nearest = sprite;
      }
    }
    return nearest;
  }

  setDegreeAngle(degreeAngle) {
    super.setDegreeAngle(degreeAngle);
    this.rPoly.setAngle(this.radAngle);
    for (let i = 0; i < ScarabSprite.drawPoints.length; i++) {
      this.rDrawPoly[i].setAngle(this.radAngle);
    }
    this.polygon = this.rPoly.polygon;
  }
}

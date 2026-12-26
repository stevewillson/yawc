import { RotationalPolygon } from "../RotationalPolygon.js";
import { WHUtil } from "../WHUtil.js";
import { BulletSprite } from "./BulletSprite.js";
import { PowerupSprite } from "./PowerupSprite.js";
import { Sprite } from "./Sprite.js";

export class GunshipSprite extends Sprite {
  static points = [
    [40, 0],
    [35, -6],
    [25, -11],
    [2, -15],
    [-25, -15],
    [-35, 0],
    [-25, 15],
    [2, 15],
    [25, 11],
    [35, 6],
  ];
  static turretPoints = [
    [22, 0],
    [-16, 0],
  ];

  constructor(x, y, game) {
    super(x, y, game);
    this.init("gs", x, y, true);

    this.spriteType = 1;
    this.shapeType = 1;

    this.setHealth(50);
    this.damage = 10;

    this.powerupType = 12;

    this.rPoly = new RotationalPolygon(GunshipSprite.points);
    this.rTurretPoly = new RotationalPolygon(GunshipSprite.turretPoints);

    this.mode = "pursue";
    this.rightSeeker = WHUtil.randInt(2) == 0;
    this.dRotate = 2;
    this.thrust = 0.25;
    this.maxThrust = 4;
    this.color = this.game.colors.colors[this.slot][0];
    this.strafeOffsetX = 0;
    this.strafeOffsetY = 0;
    this.modeTicks = 0;
  }

  behave() {
    super.behave();
    const ship = this.game.user.userSprite;
    const distance = this.distanceFrom(ship);
    if (this.spriteCycle % 40 == 0 && this.inView) {
      for (let i = 0; i < GunshipSprite.turretPoints.length; i++) {
        let bulletSprite = new BulletSprite(
          this.rTurretPoly.polygon.xpoints[i] + this.x,
          this.rTurretPoly.polygon.ypoints[i] + this.y,
          this.game,
          2,
          10,
          this.color,
          1,
        );
        bulletSprite.setSentByEnemy(this.slot, 12);
        let calcLead = this.calcLead();
        bulletSprite.setVelocity(
          6 * WHUtil.scaleVector(calcLead.x, calcLead.y),
          6 * WHUtil.scaleVector(calcLead.y, calcLead.x),
        );
        bulletSprite.addSelf();
      }
    }
    this.modeTicks++;
    switch (this.mode) {
      case "pursue": {
        this.track();
        if (distance > 300) return;
        // Choose a flank once per pass so the destination moves with the ship
        // without rotating away as the gunship approaches it.
        const bearing = Math.atan2(this.y - ship.y, this.x - ship.x);
        const flank = bearing + (this.rightSeeker ? Math.PI / 2 : -Math.PI / 2);
        this.strafeOffsetX = 200 * Math.cos(flank);
        this.strafeOffsetY = 200 * Math.sin(flank);
        this.mode = "strafe";
        this.modeTicks = 0;
        break;
      }
      case "strafe": {
        const x = ship.x + this.strafeOffsetX;
        const y = ship.y + this.strafeOffsetY;
        // Time out if the chosen flank is beyond the arena wall.
        if (distance < 120 || Math.hypot(x - this.x, y - this.y) <= 50 ||
            this.modeTicks >= 150) {
          this.mode = "retreat";
          this.modeTicks = 0;
        } else {
          this.realTrack(x, y, false);
        }
        break;
      }
      case "retreat":
        this.reverseTrack();
        if (distance > 400 || this.modeTicks >= 200 || this.health < 10) {
          this.mode = "pursue";
          this.modeTicks = 0;
          this.rightSeeker = !this.rightSeeker;
        }
        break;
    }
  }

  drawSelf(context) {
    context.strokeStyle = this.color;
    super.drawSelf(context);
    context.translate(this.x, this.y);
    for (let i = 0; i < this.rTurretPoly.polygon.npoints; i++) {
      let x = this.rTurretPoly.polygon.xpoints[i];
      let y = this.rTurretPoly.polygon.ypoints[i];
      let gunAngle = WHUtil.findAngleRad(
        this.game.user.userSprite.x,
        this.game.user.userSprite.y,
        x + this.x,
        y + this.y,
      );
      context.fillStyle = this.color;
      context.lineWidth = 1;

      context.beginPath();
      context.moveTo(x, y);
      context.arc(
        x,
        y,
        8,
        gunAngle + Math.PI / 8,
        gunAngle - Math.PI / 8,
        true,
      );
      context.lineTo(x, y);
      context.fill();

      context.beginPath();
      context.arc(x, y, 8, 0, 2 * Math.PI);
      context.stroke();
    }
    context.translate(-this.x, -this.y);
  }

  setCollided(collided) {
    super.setCollided(collided);
    if (this.shouldRemoveSelf) {
      this.killSelf(20, 10);
      PowerupSprite.genPowerup(this.x, this.y, this.game).addSelf();
      PowerupSprite.genPowerup(this.x, this.y, this.game).addSelf();
      PowerupSprite.genPowerup(this.x, this.y, this.game).addSelf();
    }
  }

  setDegreeAngle(degreeAngle) {
    super.setDegreeAngle(degreeAngle);
    this.rPoly.setAngle(this.radAngle);
    this.rTurretPoly.setAngle(this.radAngle);
  }
}

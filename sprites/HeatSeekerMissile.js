import { Rectangle } from "../Rectangle.js";
import { RotationalPolygon } from "../RotationalPolygon.js";
import { Sprite } from "./Sprite.js";

export class HeatSeekerMissile extends Sprite {
  static points = [
    [0, -8],
    [-3, -3],
    [5, 0],
    [0, 5],
  ];

  constructor(x, y, game) {
    super(x, y, game);
    this.init("hs", x, y, false);
    this.shapeRect = new Rectangle(this.x, this.y, 10, 10);

    this.spriteType = 1;

    this.setHealth(1);
    this.damage = 10;

    this.powerupType = 6;

    this.rPoly = new RotationalPolygon(HeatSeekerMissile.points);

    this.dRotate = 16;
    this.thrust = 0.1;
    this.maxThrust = 7;
    this.rotate(0);
    this.trackingSprite = this.game.user?.userSprite;
  }

  drawSelf(context) {
    if (this.spriteType == 2) {
      context.strokeStyle = this.color;
      context.beginPath();
      context.moveTo(this.x, this.y);
      for (let i = 1; i < this.lastJointPoint.length; i++) {
        const point = this.lastJointPoint[(this.index - i + 20) % 20];
        context.lineTo(point[0], point[1]);
      }
      context.stroke();
    } else {
      context.translate(this.x, this.y);
      context.strokeStyle = this.game.colors.colors[this.slot][0];
      this.rPoly.polygon.drawPolygon(context);
      context.translate(-this.x, -this.y);
    }
  }

  behave() {
    super.behave();
    if (this.spriteType == 2) {
      // Spread the salvo around one aim point, then orbit it for four seconds.
      if (this.spriteCycle >= 240) return this.killSelf();
      const phase = this.phase + this.spriteCycle * 0.1;
      const dx = this.trackingX + 45 * Math.cos(phase) - this.x;
      const dy = this.trackingY + 45 * Math.sin(phase) - this.y;
      const scale = Math.min(1, this.maxThrust / (Math.hypot(dx, dy) || 1));
      this.setVelocity(dx * scale, dy * scale);
      this.lastJointPoint[this.index][0] = this.x;
      this.lastJointPoint[this.index++][1] = this.y;
      this.index %= 20;
      return;
    }
    if (this.trackingSprite) this.realTrack(this.trackingSprite.x, this.trackingSprite.y, false);
  }

  setGood(trackingX, trackingY, phase) {
    this.spriteType = 2;
    this.trackingSprite = undefined;
    this.trackingX = trackingX;
    this.trackingY = trackingY;

    this.isBullet = true;
    this.isHeatSeeker = true;

    this.dRotate = 20;
    this.thrust = 8;
    this.maxThrust = 8;
    this.setHealth(1);
    this.damage = 50;
    this.phase = phase;

    this.index = 0;

    this.lastJointPoint = [];
    for (let i = 0; i < 20; i++) {
      this.lastJointPoint.push([this.x, this.y]);
    }
  }

  handleCrash() {
    this.killSelf(10, 15);
  }

  setCollided(collided) {
    super.setCollided(collided);
    this.killSelf(3, 15);
  }

  inViewingRect(rectangle) {
    if (this.spriteType != 2) {
      return super.inViewingRect(rectangle);
    }
    if (!rectangle.contains(this.x, this.y)) {
      let array = this.lastJointPoint[(this.index + 1 + 20) % 20];
      return rectangle.contains(array[0], array[1]);
    }
    return true;
  }
}

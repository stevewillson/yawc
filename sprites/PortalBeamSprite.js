import { Polygon } from "../Polygon.js";
import { WHUtil } from "../WHUtil.js";
import { Sprite } from "./Sprite.js";

export class PortalBeamSprite extends Sprite {
  static CHARGE_TICKS = 45;
  static ACTIVE_TICKS = 320;
  static LENGTH = 1200;

  constructor(portal, game) {
    super(portal.x, portal.y, game);
    this.init("beam", portal.x, portal.y, false);
    this.userSprite = game.user.userSprite;
    this.spriteType = 1;
    this.shapeType = 1;
    this.polygon = new Polygon([0, 0, 0, 0], [0, 0, 0, 0], 4);
    this.damage = 1;
    this.powerupType = 16;
    this.portal = portal;
    this.indestructible = true;
    this.color = portal.color;
    this.slot = portal.slot;

    const direction = WHUtil.randInt(2) ? 1 : -1;
    this.beamDirection = direction * 0.006;
    this.attackAngle = Math.atan2(
      this.userSprite.y - portal.y,
      this.userSprite.x - portal.x,
    ) - direction * 0.25;
    this.beamRad = 20;
    this.active = false;
  }

  behave() {
    if (this.portal.shouldRemoveSelf) {
      this.killSelf();
      return;
    }
    // The portal owns the origin. Ignore impulses applied to the beam itself.
    this.setLocation(this.portal.x, this.portal.y);
    const age = ++this.spriteCycle - PortalBeamSprite.CHARGE_TICKS;
    if (age <= 0) return;
    this.active = true;
    this.attackAngle += this.beamDirection;
    if (age % 30 === 0) this.beamRad--;
    if (age > PortalBeamSprite.ACTIVE_TICKS || this.beamRad <= 2) {
      this.killSelf();
      return;
    }

    // Extend the finite segment along its normal on both sides. The resulting
    // four corners let ordinary hull and projectile tests use the same edges.
    const dx = Math.cos(this.attackAngle), dy = Math.sin(this.attackAngle);
    const endX = dx * PortalBeamSprite.LENGTH, endY = dy * PortalBeamSprite.LENGTH;
    this.visibleRadius = this.beamRad;
    const nx = -dy * this.beamRad, ny = dx * this.beamRad;
    const { xpoints: x, ypoints: y } = this.polygon;
    x[0] = nx; x[1] = endX + nx; x[2] = endX - nx; x[3] = -nx;
    y[0] = ny; y[1] = endY + ny; y[2] = endY - ny; y[3] = -ny;
    this.polygon.updateBounds();
  }

  isCollision(sprite) {
    return this.active && !this.portal.shouldRemoveSelf &&
      !this.shouldRemoveSelf && super.isCollision(sprite);
  }

  setCollided(sprite) {
    if (sprite === this.userSprite) this.beamRad--;
  }

  drawSelf(context) {
    context.save();
    context.translate(this.x, this.y);
    context.rotate(this.attackAngle);
    const palette = this.game.colors.colors[this.slot];
    const charge = Math.min(1, this.spriteCycle / PortalBeamSprite.CHARGE_TICKS);
    // Use the simulated width for the entire frame, including the tick of a hit.
    const radius = this.active ? this.visibleRadius : this.beamRad * charge;
    context.lineWidth = 1;
    context.lineCap = "butt";
    for (let i = 0; i < 10; i++) {
      context.strokeStyle = this.active
        ? palette[(i + this.spriteCycle) % 20]
        : palette[Math.round(19 * (1 - charge))];
      const offset = radius * (2 * i / 9 - 1);
      context.beginPath();
      context.moveTo(0, offset);
      context.lineTo(PortalBeamSprite.LENGTH, offset);
      context.stroke();
    }
    context.restore();
  }

  inViewingRect() {
    return true;
  }
}

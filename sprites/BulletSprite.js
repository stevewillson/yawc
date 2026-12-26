import { Rectangle } from "../Rectangle.js";
import { WHUtil } from "../WHUtil.js";
import { ExplosionSprite } from "./ExplosionSprite.js";
import { ParticleSprite } from "./ParticleSprite.js";
import { Sprite } from "./Sprite.js";

export class BulletSprite extends Sprite {
  constructor(x, y, game, bulletDamage, bulletSize, internalColor, spriteType) {
    super(x, y, game);
    super.init("blt", x, y, true);
    this.shapeRect = new Rectangle(x - 5, y - 5, bulletSize, bulletSize);

    this.spriteType = spriteType;
    if (this.spriteType == 2) {
      this.color = this.game.color;
      this.countTowardsQuota = true;
    } else {
      this.countTowardsQuota = false;
    }

    this.setHealth(1);
    this.damage = bulletDamage;

    this.powerupType = undefined;

    this.internalColor = internalColor;
    this.isBullet = true;
    this.isPowerup = false;
    this.offx = undefined;
    this.offy = undefined;
    this.powerupShipType = undefined;
    this.concussive = false;
  }

  addSelf() {
    super.addSelf();
    if (this.countTowardsQuota) {
      this.game.nBullets++;
    }
  }

  drawSelf(context) {
    context.strokeStyle = this.internalColor;
    context.translate(this.x, this.y);

    context.lineWidth = 1;

    if (this.concussive) {
      context.strokeStyle = this.internalColor;
      WHUtil.drawCenteredCircle(context, 0, 0, 10);
      WHUtil.setColor(
        context,
        this.game.colors.colors[this.slot][this.spriteCycle % 20],
      );
      context.beginPath();
      context.arc(0, 0, 7, 0, 2 * Math.PI);
      context.fill();

      context.moveTo(0, 0);
      context.lineTo(this.offx, this.offy);
      context.stroke();
    } else {
      context.beginPath();

      context.moveTo(-8, -8);
      context.lineTo(8, 8);

      context.moveTo(-8, 8);
      context.lineTo(8, -8);

      context.fillRect(-3, -3, 6, 6);

      context.strokeStyle = this.color;

      context.moveTo(-this.shapeRect.width, 0);
      context.lineTo(this.shapeRect.width, 0);

      context.moveTo(0, -this.shapeRect.width);
      context.lineTo(0, this.shapeRect.width);
      context.stroke();

      if (this.isPowerup) {
        WHUtil.drawCenteredCircle(context, 0, 0, 20);

        let shiftedNumber = this.powerupType - 6;
        let powerupNumber;
        if (shiftedNumber <= 0) {
          powerupNumber = 0;
        } else {
          powerupNumber = shiftedNumber;
        }

        let img = WHUtil.smallPowerups;
        let imgWidth = 21;
        let imgHeight = 17;

        context.drawImage(
          img,
          powerupNumber + powerupNumber * imgWidth + 1,
          1,
          imgWidth,
          imgHeight - 2,
          -8,
          -5,
          imgWidth,
          imgHeight - 2,
        );
      }

      context.moveTo(0, 0);
      context.lineTo(this.offx, this.offy);
      context.stroke();
    }
    context.translate(-this.x, -this.y);
  }

  setCollided(collided) {
    if (this.shouldRemoveSelf) return;
    // Wormholes absorb bullets even though they deal zero hull damage.
    if (collided.spriteName === "wh") this.shouldRemoveSelf = true;
    super.setCollided(collided);
    if (this.concussive) {
      let angle = WHUtil.findAngle(collided.x, collided.y, this.x, this.y);
      collided.vx += 5 * Math.cos(angle * WHUtil.DTOR);
      collided.vy += 5 * Math.sin(angle * WHUtil.DTOR);
    }
    if (this.shouldRemoveSelf) {
      if (this.isPowerup) {
        let explosionSprite = new ExplosionSprite(
          this.x,
          this.y,
          this.game,
          this.game.slot,
        );
        explosionSprite.setPowerupExplosion();
        explosionSprite.addSelf();
      } else {
        let explosionSprite2 = new ExplosionSprite(
          this.x,
          this.y,
          this.game,
          9,
        );
        explosionSprite2.RINGS = 2;
        explosionSprite2.addSelf();
      }
      let particleSprite = new ParticleSprite(this.x, this.y, this.game, 8, 5);
      particleSprite.addSelf();
    }
  }

  setSentByEnemy(source, powerupShipType) {
    this.inheritOwner(source);
    this.powerupShipType = powerupShipType;
  }

  removeSelf() {
    if (!this.game.allSprites.has(this.spriteId)) return;
    super.removeSelf();
    if (this.shotId !== undefined) {
      this.game.gameNetLogic.network?.sendPacket({
        type: "discardPowerup", shotId: this.shotId,
      });
    }
    if (this.countTowardsQuota) {
      this.game.nBullets--;
    }
  }

  setVelocity(vx, vy) {
    this.vx = vx;
    this.vy = vy;
    this.offx = -1 * (this.vx * 8);
    this.offy = -1 * (this.vy * 8);
  }

  setPowerup(powerupType) {
    this.powerupType = powerupType;
    this.isPowerup = true;
  }

  // remove the bullet after 100 spriteCycles
  behave() {
    super.behave();
    if (this.spriteCycle > 100) {
      this.shouldRemoveSelf = true;
    }
  }
}

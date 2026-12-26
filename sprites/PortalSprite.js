import { Rectangle } from "../Rectangle.js";
import { WHUtil } from "../WHUtil.js";
import { ArtillerySprite } from "./ArtillerySprite.js";
import { EMPSprite } from "./EMPSprite.js";
import { GhostPudSprite } from "./GhostPudSprite.js";
import { GunshipSprite } from "./GunshipSprite.js";
import { HeatSeekerMissile } from "./HeatSeekerMissile.js";
import { InflatorSprite } from "./InflatorSprite.js";
import { MineLayerSprite } from "./MineLayerSprite.js";
import { MineSprite } from "./MineSprite.js";
import { NukeSprite } from "./NukeSprite.js";
import { PortalBeamSprite } from "./PortalBeamSprite.js";
import { PortalTurretSprite } from "./PortalTurretSprite.js";
import { PowerupSprite } from "./PowerupSprite.js";
import { ScarabSprite } from "./ScarabSprite.js";
import { Sprite } from "./Sprite.js";
import { UFOSprite } from "./UFOSprite.js";
import { WallCrawlerSprite } from "./WallCrawlerSprite.js";

export class PortalSprite extends Sprite {
  static ATTACK_DELAY = 30;

  constructor(degrees, game, user) {
    super(0, 0, game);
    this.init("wh", this.x, this.y, true);
    this.shapeRect = new Rectangle(this.x - 60, this.y - 30, 120, 60);

    this.spriteType = 1;

    this.damage = 0;

    this.outgoingPowerups = [];
    this.pendingAttacks = [];

    this.currentDegrees = degrees;
    this.currentArcs = this.currentDegrees * 0.017453292519943295;
    this.warpingIn = true;
    this.warpDist = 0;
    this.setOrbit();

    this.indestructible = true;
    this.damageTaken = 0;
    this.user = user;
    this.color = user.color;
    this.slot = user.slot;
    this.shouldGenEnemy = false;
  }

  // The rings repeat every 20 ticks. Cache only phases actually seen,
  // and let the cache go when this portal leaves the game.
  ringFrames = [];

  ringFrame() {
    const shades = this.game.colors.colors[this.slot];
    const phase = this.spriteCycle % shades.length;
    if (this.ringFrames[phase]) return this.ringFrames[phase];

    // The outer ellipse has radii 118 and 59. Leave a margin for its stroke.
    const frame = document.createElement("canvas");
    frame.width = 240;
    frame.height = 122;
    const ctx = frame.getContext("2d");
    for (let i = 30; i < 60; i++) {
      ctx.strokeStyle = shades[(phase + i) % shades.length];
      ctx.beginPath();
      ctx.ellipse(120, 61, i * 2, i, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
    // The original label pass also outlined the outer ring in the team color.
    ctx.strokeStyle = this.color;
    ctx.stroke();
    this.ringFrames[phase] = frame;
    return frame;
  }

  drawSelf(context) {
    context.lineWidth = 1;
    context.drawImage(this.ringFrame(), this.x - 120, this.y - 61);
    context.beginPath();

    // set the font to the WormholeModel's large font
    context.strokeStyle = this.color;
    context.fillStyle = this.color;
    context.font = "20pt helvetica";
    context.textAlign = "center";
    context.fillText(`${this.user.username}'s WORMHOLE`, this.x, this.y + 80);

    this.game.drawEnemyTeamShape(context, this.x - 70, this.y + 70);

    // draw the bullet powerups going into the portal
    for (let i = this.outgoingPowerups.length - 1; i >= 0; i--) {
      let bulletSprite = this.outgoingPowerups[i];
      const img = WHUtil.smallPowerups;
      const imgWidth = 21;
      const imgHeight = 17;
      let shiftedNumber = bulletSprite.powerupType - 6;
      let powerupNumber;
      if (shiftedNumber <= 0) {
        powerupNumber = 0;
      } else {
        powerupNumber = shiftedNumber;
      }
      context.drawImage(
        img,
        powerupNumber + powerupNumber * imgWidth + 1,
        1,
        imgWidth,
        imgHeight - 2,
        this.x + bulletSprite.x - 8,
        this.y + bulletSprite.y - 5,
        imgWidth,
        imgHeight - 2,
      );
    }
  }

  behave() {
    super.behave();
    // Age outgoing effects on simulation ticks, including off-screen portals.
    for (let i = this.outgoingPowerups.length - 1; i >= 0; i--) {
      const bullet = this.outgoingPowerups[i];
      bullet.setLocation(bullet.x * 0.95, bullet.y * 0.95);
      if (++bullet.spriteCycle > 10) this.outgoingPowerups.splice(i, 1);
    }
    this.setOrbit();
    if (this.shouldGenEnemy) {
      switch (WHUtil.randInt(5)) {
        case 0:
        case 1: {
          new InflatorSprite(this.x, this.y, this.game).addSelf();
          break;
        }
        case 2:
        case 3: {
          new UFOSprite(this.x, this.y, this.game).addSelf();
          break;
        }
        case 4: {
          new GunshipSprite(this.x, this.y, this.game).addSelf();
          break;
        }
      }
      this.shouldGenEnemy = false;
    }

    // Network messages can arrive in batches. Each attack gets a queue
    // entry even when several share the same deadline.
    while (this.pendingAttacks.length && this.pendingAttacks[0].due <= this.spriteCycle) {
      const value = this.pendingAttacks.shift();
      switch (value.powerupType) {
        default: {
          break;
        }
        case 7:
        case 9:
        case 10:
        case 11:
        case 12:
        case 13:
        case 15:
        case 16:
        case 17:
        case 18:
        case 19: {
          this.genEnemy(
            this.x,
            this.y,
            this.game,
            this,
            value.powerupType,
            value.fromUserId,
            value.upgrade,
          );
          break;
        }
        case 6: {
          this.genHeatSeekerMissiles(
            this.x,
            this.y,
            this.game,
            value.fromUserId,
          );
          break;
        }
        case 8: {
          this.genMines(this.x, this.y, this.game, value.fromUserId);
          break;
        }
        case 14: {
          this.genNuke(this.x, this.y, this.game, value.fromUserId);
          break;
        }
      }
    }
  }

  setLocation(x, y) {
    super.setLocation(x, y);
    // Warp and orbit move after Sprite.move has updated the previous bounds.
    this.shapeRect.setLocation(x - this.shapeRect.width / 2, y - this.shapeRect.height / 2);
  }

  setOrbit() {
    if (!this.warpingIn) {
      this.setLocation(
        this.game.orbitDistance * Math.cos(this.currentArcs) +
          this.game.world.width / 2,
        this.game.orbitDistance * Math.sin(this.currentArcs) +
          this.game.world.height / 2,
      );
      this.currentDegrees += 0.5;
      this.currentDegrees %= 360;
      this.currentArcs = this.currentDegrees * 0.017453292519943295;
      return;
    }
    if (this.warpDist < this.game.orbitDistance) {
      this.setLocation(
        this.warpDist * Math.cos(this.currentArcs) + this.game.world.width / 2,
        this.warpDist * Math.sin(this.currentArcs) + this.game.world.height / 2,
      );
      this.warpDist += Math.max(6, this.game.orbitDistance - this.warpDist) / 3;
      return;
    }
    this.warpingIn = false;
  }

  /**
   * genEnemy
   * use random numbers to generate new enemies
   * add the enemy to the sprite array
   */
  genEnemy(x, y, game, portal, n3, userId, b) {
    let enemyRatio = PowerupSprite.enemyRatios[n3];
    if (n3 == 18) {
      enemyRatio += b;
    }
    for (let b2 = 0; b2 < enemyRatio; b2++) {
      let spriteXLoc = x + WHUtil.randInt(70);
      let spriteYLoc = y + WHUtil.randInt(70);
      let sprite = null;

      switch (n3) {
        case 9: {
          sprite = new UFOSprite(spriteXLoc, spriteYLoc, game);
          break;
        }
        case 10: {
          sprite = new InflatorSprite(spriteXLoc, spriteYLoc, game);
          break;
        }
        case 11: {
          sprite = new MineLayerSprite(spriteXLoc, spriteYLoc, game);
          break;
        }
        case 12: {
          sprite = new GunshipSprite(spriteXLoc, spriteYLoc, game);
          break;
        }
        case 15: {
          sprite = new WallCrawlerSprite(
            spriteXLoc,
            spriteYLoc,
            game,
            WHUtil.randInt(2) == 0,
          );
          break;
        }
        case 13: {
          sprite = new ScarabSprite(spriteXLoc, spriteYLoc, game, portal);
          break;
        }
        case 16: {
          sprite = new PortalBeamSprite(portal, game);
          break;
        }
        case 7: {
          sprite = new PortalTurretSprite(portal, game);
          break;
        }
        case 17: {
          sprite = new EMPSprite(portal, game);
          break;
        }
        case 18: {
          sprite = new GhostPudSprite(portal, b2, game);
          break;
        }
        case 19: {
          sprite = new ArtillerySprite(spriteXLoc, spriteYLoc, game);
          break;
        }
        default: {
          sprite = new InflatorSprite(spriteXLoc, spriteYLoc, game);
          break;
        }
      }
      sprite.setUser(userId);
      sprite.sentByUser = true;
      sprite.setDegreeAngle(WHUtil.randInt(360));
      sprite.addSelf();
    }
  }

  setCollided(sprite) {
    if (sprite.isBullet) {
      sprite.shouldRemoveSelf = true;
      // Game.doCollisions already dispatched the projectile's impact.
      // Absorb Hunter missiles without charging the next pickup.
      if (sprite.isHeatSeeker) return;
      this.damageTaken += sprite.damage;
      if (this.damageTaken > 150) {
        // the portal is shot enough, generate a powerup
        let powerupSprite = PowerupSprite.genPowerup(this.x, this.y, this.game);
        powerupSprite.addSelf();
        this.damageTaken = 0;
      }
      let bulletSprite = sprite;
      if (bulletSprite.isPowerup) {
        this.outgoingPowerups.push(bulletSprite);
        bulletSprite.setLocation(
          bulletSprite.x - this.x,
          bulletSprite.y - this.y,
        );
        bulletSprite.spriteCycle = 0;
        this.game.usePowerup(
          bulletSprite.powerupType,
          bulletSprite.upgradeLevel,
          this.user.userId,
          bulletSprite.shotId,
        );
        bulletSprite.shotId = undefined;
      }
    }
  }

  genBadPowerupEffect(powerupType, fromUserId, b2) {
    this.pendingAttacks.push({
      due: this.spriteCycle + PortalSprite.ATTACK_DELAY,
      upgrade: b2,
      powerupType,
      fromUserId,
    });
  }

  genHeatSeekerMissiles(x, y, game, userId) {
    for (let i = 0; i < 12; i++) {
      let heatSeekerMissile = new HeatSeekerMissile(
        x + WHUtil.randInt(50),
        y + WHUtil.randInt(50),
        game,
      );
      heatSeekerMissile.rotate(WHUtil.randInt(360));
      heatSeekerMissile.doMaxThrust(heatSeekerMissile.maxThrust);
      heatSeekerMissile.addSelf();
      heatSeekerMissile.setUser(userId);
    }
  }

  /**
   * genMines
   */
  genMines(x, y, game, userId) {
    let n3 = 0.4188790204786391;
    let n4 = 0;

    for (let i = 0; i < 15; i++) {
      let mineSprite = new MineSprite(x, y, game);
      mineSprite.vx = Math.cos(n4) * 6;
      mineSprite.vy = Math.sin(n4) * 6;
      mineSprite.setUser(userId);
      mineSprite.addSelf();
      n4 += n3;
    }
  }

  genNuke(x, y, game, userId) {
    const nukeSprite = new NukeSprite(x, y, game);
    nukeSprite.setUser(userId);
    nukeSprite.setVelocity(
      (x - this.game.world.width / 2) / 125,
      (y - this.game.world.height / 2) / 125,
    );
    nukeSprite.addSelf();
  }
}

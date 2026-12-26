import { isShipType } from "../ShipType.js";
import { HeatSeekerMissile } from "./HeatSeekerMissile.js";
import { RotationalPolygon } from "../RotationalPolygon.js";
import { WHUtil } from "../WHUtil.js";
import { BulletSprite } from "./BulletSprite.js";
import { ExplosionSprite } from "./ExplosionSprite.js";
import { ShrapnelSprite } from "./ShrapnelSprite.js";
import { Sprite } from "./Sprite.js";
import { ThrustSprite } from "./ThrustSprite.js";

export class UserSprite extends Sprite {
  static shipShapes = [
    // tank ship coordinates
    [
      [-3, -14],
      [-3, -18],
      [-5, -15],
      [-7, -3],
      [-19, -6],
      [-16, 1],
      [-9, 5],
      [-6, 8],
      [6, 8],
      [9, 5],
      [16, 1],
      [19, -6],
      [7, -3],
      [5, -15],
      [3, -18],
      [3, -14],
    ],
    [
      [0, -18],
      [-4, -4],
      [-12, 5],
      [-5, 5],
      [-3, 9],
      [3, 9],
      [5, 5],
      [12, 5],
      [4, -4],
      [0, -18],
    ],
    [
      [-3, -16],
      [-6, 14],
      [-10, -7],
      [-12, -2],
      [-12, 2],
      [-5, 19],
      [-8, 2],
      [-3, 2],
      [0, 22],
      [0, 22],
      [3, 2],
      [8, 2],
      [5, 19],
      [12, 2],
      [12, -2],
      [10, -7],
      [6, 14],
      [3, -16],
    ],
    [
      [-3, -12],
      [-6, -3],
      [-6, 3],
      [-10, 5],
      [-10, 20],
      [-3, 20],
      [-3, 5],
      [-10, 5],
      [-6, 10],
      [6, 10],
      [10, 5],
      [3, 5],
      [3, 20],
      [10, 20],
      [10, 5],
      [6, 3],
      [6, -3],
      [3, -12],
    ],
    [
      [0, -18],
      [-4, -15],
      [-4, -12],
      [-7, -9],
      [-13, -10],
      [-10, -6],
      [-10, 7],
      [-13, 13],
      [-7, 10],
      [0, 15],
      [0, 15],
      [7, 10],
      [13, 13],
      [10, 7],
      [10, -6],
      [13, -10],
      [7, -9],
      [4, -12],
      [4, -15],
      [0, -18],
    ],
    [
      [0, -15],
      [-15, 11],
      [-5, 5],
      [-10, 11],
      [0, 7],
      [0, 7],
      [10, 11],
      [5, 5],
      [15, 11],
      [0, -15],
    ],
    [
      [0, -18],
      [-7, 9],
      [-13, 10],
      [-10, 6],
      [-4, 15],
      [-4, 12],
      [0, 18],
      [0, 18],
      [4, 12],
      [4, 15],
      [10, 6],
      [13, 10],
      [7, 9],
      [0, -18],
    ],
    [
      [0, -37],
      [-15, -37],
      [-15, -24],
      [-8, -24],
      [-8, -15],
      [-22, -15],
      [-22, -19],
      [-29, -19],
      [-29, 19],
      [-22, 19],
      [-22, 12],
      [0, 12],
      [0, 12],
      [22, 12],
      [22, 19],
      [29, 19],
      [29, -19],
      [22, -19],
      [22, -15],
      [8, -15],
      [8, -24],
      [15, -24],
      [15, -37],
      [0, -37],
    ],
    [
      [0, -25],
      [-10, -25],
      [-10, -16],
      [-5, -16],
      [-5, -10],
      [-15, -10],
      [-15, -13],
      [-19, -13],
      [-19, 13],
      [-15, 13],
      [-15, 8],
      [0, 8],
      [0, 8],
      [15, 8],
      [15, 13],
      [19, 13],
      [19, -13],
      [15, -13],
      [15, -10],
      [5, -10],
      [5, -16],
      [10, -16],
      [10, -25],
      [0, -25],
    ],
  ];

  // Preview drawing only reads these points. Each flying ship still owns
  // a separate RotationalPolygon because steering mutates its coordinates.
  static previewPolygons = UserSprite.shipShapes.map(points => WHUtil.createPolygon(points));

  static fighterData = [
    {
      // tank
      yTranslation: 3,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 5,
      maxThrust: 6,
      thrust: 0.1,
      health: 280,
      shotUpgrade: 2,
      thrustUpgrade: 0,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 0,
      unused: 0,
      shipPermissions: 10,
    },
    {
      yTranslation: 4,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 7,
      maxThrust: 7,
      thrust: 0.25,
      health: 240,
      shotUpgrade: 1,
      thrustUpgrade: 1,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 0,
      unused: 0,
      shipPermissions: 10,
    },

    {
      yTranslation: 0,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 10,
      maxThrust: 10,
      thrust: 0.48,
      health: 200,
      shotUpgrade: 0,
      thrustUpgrade: 3,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 0,
      unused: 0,
      shipPermissions: 10,
    },
    {
      yTranslation: -2,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 12,
      maxThrust: 11,
      thrust: 0.35,
      health: 180,
      shotUpgrade: 0,
      thrustUpgrade: 2,
      trackingCannons: 1,
      trackingFiringRate: 12,
      specialType: 0,
      unused: 0,
      shipPermissions: 12,
    },
    {
      yTranslation: 0,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 4.5,
      maxThrust: 5.2,
      thrust: 0.15,
      health: 250,
      shotUpgrade: 1,
      thrustUpgrade: 1,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 1,
      unused: 0.0,
      shipPermissions: 12,
    },
    {
      yTranslation: 0,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 1,
      maxThrust: 1,
      thrust: 0.1,
      health: 190,
      shotUpgrade: 3,
      thrustUpgrade: 3,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 2,
      unused: 0,
      shipPermissions: 14,
    },
    {
      yTranslation: 0,
      shipScale: 1,
      zoomScale: 3,
      dRotate: 4.8,
      maxThrust: 7,
      thrust: 0.3,
      health: 220,
      shotUpgrade: 0,
      thrustUpgrade: 1,
      trackingCannons: 0,
      trackingFiringRate: 0,
      specialType: 3,
      unused: 0,
      shipPermissions: 12.0,
    },
    {
      yTranslation: 0,
      shipScale: 0.5,
      zoomScale: 1.5,
      dRotate: 2,
      maxThrust: 3.9,
      thrust: 0.11,
      health: 300,
      shotUpgrade: 0,
      thrustUpgrade: 2,
      trackingCannons: 2,
      trackingFiringRate: 14,
      specialType: 4,
      unused: 0,
      shipPermissions: 14,
    },
  ];

  static shipDescriptions = [
    [
      "The Tank",
      "The Tank is the ultimate in",
      "destructive capabilities. Meant to slug it",
      "out with larger ships, the Tank's armor",
      "& guns are fomidable right off the bat.",
      "Item acquisition is much slower, but",
      "with increased firepower, the board",
      "should be littered with the items from",
      "the carcasses of your enemies",
    ],
    [
      "The Wing",
      "The Wing is a balanced mix of speed",
      "& armor.  The Wing is specially designed",
      "to be a smaller target for the numerous",
      "enemies you are to face.  The Wing",
      "offers a good compromise for those",
      "starting off in the New Grounds.",
    ],
    [
      "The Squid",
      "The Squid is a light ship designed",
      "for quick item acquisition on the field",
      "of battle.  The thrusters have been",
      "maxed out and the speed and accel.",
      "borders on reckless. The light armor is",
      "balanced with an increase in evasion",
      "abilities.",
      "Only those of fast reflexes need apply.",
    ],
    [
      "The Rabbit",
      "The Rabbit is a light ship designed",
      "for hit and run engagements. The Rabbit",
      "sacrifices armor for a special tracking",
      "cannon typical of corvettes and larger",
      "ships.  Upgrade your weapon systems to",
      "maximize the effectiveness of this ship.",
    ],
    [
      "The Turtle",
      "The Turtle is a modified Tank with",
      "a built-in high powered weapon, the",
      "Turtle Cannon.  The TC destroys all",
      "visible targets, making it a formidable",
      "ship.  The main drawback is that the",
      "TC is so effective that the Turtle",
      "often takes damage when using it.",
      "Use the 'd' key to activate Turtle Cannon.",
    ],
    [
      "The Flash",
      "The Flash is an experimental 'hybrid'",
      "ship.  It can tranform between two",
      "states, the Squid and Tank states,",
      "where it can mimic that particular ship.",
      "The benefit of the Flash is the pilot can",
      "stand and fight or hit and run when",
      "necessary. The downside is that the",
      "Flash cannot be upgraded...",
      "Use the 'd' key to transform.",
    ],
    [
      "The Hunter",
      "The Hunter is a fast, but not very",
      "agile missile corvette.  Its array of 17",
      "Piranha missiles can function as both",
      "an offensive and defensive weapon.",
      "The Piranhas are designed as an area",
      "effect weapon, and circle in close",
      "proximity of the targetted area.",
      "Hunter can generate new missiles over",
      "time, or the pilot can refill his arsenal",
      "by capturing HeatSeeker powerups.",
      "Use the 'd' key to use missiles.",
    ],
    [
      "The Flagship",
      "The Flagship is a capitol ship, meant",
      "to command a squadron of fighters.",
      "Center Fleet has decided to include",
      "testing the Flagship in battle scenarios.",
      "The Flagship contains a large",
      "attracter/repulser (A/R) unit that draws",
      "powerups in, and pushes enemies out.",
      "The drawback is that when the A/R unit",
      "is on, there is not enough power to run",
      "the tracking guns, thrusters, or main",
      "cannon.",
      "Use the 'd' key to activate A/R.",
    ],
  ];

  static shotData = [
    [10, 5, 1, 20, 8],
    [14, 5, 1, 14, 6],
    [8, 5, 2, 28, 6],
    [10, 5, 2, 34, 6],
  ];

  static TURTLE_COST = 15;
  static TURTLE_COOLDOWN = 300;
  static SHIFT_COOLDOWN = 30;
  static SALVO_COOLDOWN = 60;
  static SALVO_SIZE = 17;
  static FIELD_RADIUS = 300;
  static HEAT_SEEKER_REGEN_MS = 20000;
  static bulletColors = ["white", "blue", "magenta", "red"];

  constructor(x, y, shipSelect, game) {
    super(x, y, game);
    this.init("user", x, y, true);
    if (!isShipType(shipSelect)) shipSelect = 0;

    // sprite type - 1 - badGuy
    // sprite type - 2 - goodGuy
    this.spriteType = 2;
    this.shapeType = 1;

    // set ship parameters based on the fighterData
    this.setHealth(UserSprite.fighterData[shipSelect].health);
    this.damage = 1000000;

    this.rPoly = new RotationalPolygon(UserSprite.shipShapes[shipSelect]);
    // Initialize the hull even when the heading is zero.
    this.rotate(0);
    this.shapeRect = this.getShapeRect();

    this.user = this.game.gameNetLogic.clientUserManager.users.get(
      this.game.gameNetLogic.userId,
    );
    this.shipSelect = shipSelect;

    // set the shot, thrust, and retro upgrade status
    this.thrustUpgradeStatus = 0;
    this.shotUpgrade = 0;
    this.maxShotUpgrade = false;
    this.maxThrustUpgrade = false;
    // set the ship's basic parameters
    this.dRotate = UserSprite.fighterData[shipSelect].dRotate;
    this.maxThrust = UserSprite.fighterData[shipSelect].maxThrust;
    this.thrust = UserSprite.fighterData[shipSelect].thrust;
    this.trackingFiringRate =
      UserSprite.fighterData[shipSelect].trackingFiringRate;

    // upgrade the ship's cannon
    this.setShot(0);
    for (let i = 0; i < UserSprite.fighterData[shipSelect].shotUpgrade; i++) {
      this.upgradeShot();
    }

    // upgrade thrust
    if (UserSprite.fighterData[shipSelect].thrustUpgrade >= 1) {
      this.thrustUpgradeStatus =
        UserSprite.fighterData[shipSelect].thrustUpgrade;
      this.retros = true;
      this.maxThrustUpgrade = this.thrustUpgradeStatus >= 3;
    }

    this.trackingCannons = UserSprite.fighterData[shipSelect].trackingCannons;
    this.specialType = UserSprite.fighterData[shipSelect].specialType;
    this.specialReadyAt = 0;
    this.nextTrackingShot = this.trackingFiringRate;
    this.shieldCyclesLeft = 0;
    if (this.specialType === 2) this.setForm(0);

    // ship state
    this.isUnderEMPEffect = false;

    this.thrustCount = 0;
    this.thrustOn = false;

    this.firePrimaryWeapon = false;
    this.queuedShots = 0;

    this.lastShotCycle = 0;
    this.heatSeekerRounds = 3;
    this.nextHSRegen = game.getTimeElapsed() + UserSprite.HEAT_SEEKER_REGEN_MS;
    this.killedBy = "";
    this.damagingPowerup = undefined;
    this.strDamagedByUser = undefined;
  }

  drawPermanentPowerups(context) {
    context.translate(110, 25);
    const polygon = UserSprite.previewPolygons[this.shipSelect];

    context.lineWidth = 1;

    context.strokeStyle = this.color;
    context.fillStyle = this.color;
    polygon.drawPolygon(context);

    context.strokeStyle = "#00FF00";
    context.fillStyle = "#00FF00";

    context.fillText(`GUN: x${this.bulletType}`, -85, -5);
    context.fillText(`THR: x${this.thrustUpgradeStatus}`, -85, 10);

    context.fillText("RAPID FIRE", 50, -5);
    context.fillText(`${this.retros ? "RETROS" : "NO RETROS"}`, 50, 15);

    context.beginPath();
    context.arc(0, -10, 8, 0, 2 * Math.PI);
    context.stroke();

    context.beginPath();
    context.moveTo(-8, -10);
    context.lineTo(-40, -10);
    context.stroke();

    context.beginPath();
    context.moveTo(8, -10);
    context.lineTo(40, -10);
    context.stroke();

    context.beginPath();
    context.moveTo(-40, 10);
    context.lineTo(-20, 10);
    context.lineTo(0, 7);
    context.stroke();

    context.beginPath();
    context.moveTo(40, 10);
    context.lineTo(20, 10);
    context.lineTo(8, 0);
    context.stroke();

    context.translate(-110, -25);
  }

  upgradeShot() {
    if (!this.maxShotUpgrade) {
      this.setShot(this.bulletType + 1);
      if (this.bulletType >= UserSprite.shotData.length - 1) {
        this.maxShotUpgrade = true;
      }
    }
  }

  setShot(bulletType) {
    this.bulletType = bulletType;
    this.bulletDamage = UserSprite.shotData[this.bulletType][0];
    this.bulletSize = UserSprite.shotData[this.bulletType][1];
    this.numShots = UserSprite.shotData[this.bulletType][2];
    this.maxShots = UserSprite.shotData[this.bulletType][3];
    this.shotDelay = UserSprite.shotData[this.bulletType][4];
    this.game.refreshUserBar = true;
  }

  upgradeThrust(n) {
    if (!this.maxThrustUpgrade) {
      this.thrustUpgradeStatus++;
      this.thrust += n;
      this.game.refreshUserBar = true;
      if (this.thrustUpgradeStatus >= 3) {
        this.maxThrustUpgrade = true;
      }
    }
  }

  setCollided(collided) {
    if (this.shouldRemoveSelf) return;
    let health = this.health;
    super.setCollided(collided);
    if (this.shouldRemoveSelf) {
      // the sprite was killed
      const killerSlot = collided.attackerSlot();
      if (killerSlot != null) {
        this.game.sendEvent("killed by " + this.game.room.getUser(killerSlot));
      } else if (collided.ownerId == null && collided.color != null) {
        // Keep the computer in the kill feed without sending a player slot.
        this.game.sendEvent("killed by COMPUTER");
      }
      new ExplosionSprite(this.x, this.y, this.game, this.user.slot).addSelf();
      new ShrapnelSprite(
        this.x,
        this.y,
        this.game,
        30,
        this.game.color,
        50,
      ).addSelf();
      for (let i = 0; i < 3; i++) {
        let x = this.x + WHUtil.randInt(10);
        let y = this.y + WHUtil.randInt(10);
        new ExplosionSprite(x, y, this.game, this.user.slot).addSelf();
        new ShrapnelSprite(x, y, this.game, 30, this.game.color, 50).addSelf();
      }

      this.queuedShots = 0;
      this.game.sendUserDestroyed(killerSlot);
      return;
    }
    if (health != this.health) {
      this.strDamagedByUser = null;
      this.damagingPowerup = undefined;
      this.lostHealth = health - this.health;
      if (collided.sentByUser && collided.attackerSlot() != null) {
        // set the username for the damaging user
        this.strDamagedByUser = this.game.room.getUser(collided.slot);
        this.damagingPowerup = collided.powerupType;
      }
      // Enemy projectiles also change health, even without player attribution.
      this.game.sendState();
      new ShrapnelSprite(
        this.x,
        this.y,
        this.game,
        10,
        this.game.color,
      ).addSelf();
    }
  }

  fireBullet() {
    if (this.game.gameNetLogic.soundOn) {
      this.game.fireSound.play();
    }
    if (this.numShots == 1) {
      this.fireBulletAngle(this.radAngle);
    } else if (this.numShots == 2) {
      this.fireBulletAngle(this.radAngle - 0.05);
      this.fireBulletAngle(this.radAngle + 0.05);
    }
  }

  fireBulletAngle(angle, tracking = false) {
    let bulletSprite = new BulletSprite(
      Math.cos(angle) * 12 + this.x,
      Math.sin(angle) * 12 + this.y,
      this.game,
      this.bulletDamage,
      this.bulletSize,
      UserSprite.bulletColors[this.bulletType],
      2,
    );
    bulletSprite.setUser(this.user.userId);
    bulletSprite.setVelocity(
      Math.cos(angle) * 10 + this.vx,
      Math.sin(angle) * 10 + this.vy,
    );
    bulletSprite.addSelf();
    if (!tracking) this.lastShotCycle = this.spriteCycle + this.shotDelay;
  }

  // called every cycle to draw the user's ship
  drawSelf(context) {
    if (this.bInvisible || this.shouldRemoveSelf) {
      return;
    }
    context.translate(this.x, this.y);
    this.rPoly.polygon.drawPolygon(context, this.game.colors.colors[this.user.slot][0]);
    if (this.shieldCyclesLeft > 0 || this.isFiringAttractor) {
      context.strokeStyle = this.isFiringAttractor ? "cyan" : "lime";
      WHUtil.drawCenteredCircle(context, 0, 0,
        this.isFiringAttractor ? UserSprite.FIELD_RADIUS : 30);
    }
    if (this.specialType) {
      context.fillStyle = "white";
      context.font = "12px Helvetica";
      context.textAlign = "center";
      const label = this.specialLabel();
      const remaining = Math.max(0, this.specialReadyAt - this.spriteCycle);
      context.fillText("D · " + label +
        (remaining ? " " + Math.ceil(remaining / 60) + "s" : ""), 0, -38);
    }
    if (this.health < this.MAX_HEALTH / 3) {
      WHUtil.setColor(context, "red");
    } else if (this.health < (2 / 3) * this.MAX_HEALTH) {
      WHUtil.setColor(context, "yellow");
    } else {
      WHUtil.setColor(context, "green");
    }
    context.lineWidth = 1;
    let i = 20 * (this.health / this.MAX_HEALTH);
    context.beginPath();
    context.strokeRect(18, 18, 5, 20);
    context.fillRect(18, 38 - i, 5, i);
    context.stroke();
    this.game.drawTeamShape(context, 25, 15);
    context.translate(-this.x, -this.y);
  }

  rotate(degrees) {
    super.rotate(degrees);
    // Ship artwork points up, while the physics heading starts at +X.
    // Apply the offset once per turn so drawing and collision use one hull.
    this.rPoly.setAngle(this.radAngle + Math.PI / 2);
  }

  drawOneThrust(angle, offset) {
    let thrustSprite = new ThrustSprite(
      this.x - offset * (Math.cos(angle) * 12),
      this.y - offset * (Math.sin(angle) * 12),
      this.game,
    );
    thrustSprite.vx = -2 * this.vx;
    thrustSprite.vy = -2 * this.vy;
    thrustSprite.addSelf();
  }

  emitThrust() {
    if (this.thrustCount > 3) {
      let i = this.spriteCycle % 20;
      this.drawOneThrust((this.angle + i) * 0.017453292519943295, 3);
      this.drawOneThrust((this.angle - i) * 0.017453292519943295, 3);
    }
    this.drawOneThrust(this.radAngle, 2);
  }

  handleThrust() {
    this.doMaxThrust(this.thrust);

    if (this.game.gameNetLogic.soundOn) {
      this.game.thrustSound.play();
    }
  }

  firePowerup() {
    if (this.user.numPowerups > 0) {
      let x = Math.cos(this.radAngle) * 12 + this.x;
      let y = Math.sin(this.radAngle) * 12 + this.y;

      if (this.game.gameNetLogic.soundOn) {
        this.game.fireSound.play();
      }

      this.game.refreshUserBar = true;
      this.user.numPowerups--;
      const bulletSprite = new BulletSprite(
        x,
        y,
        this.game,
        100,
        20,
        "orange",
        2,
      );
      // One secondary launch per tick. Record it before a possible same-tick
      // portal hit and before the end-of-tick inventory snapshot.
      bulletSprite.setUser(this.user.userId);
      bulletSprite.shotId = this.game.cycle;
      this.game.gameNetLogic.network?.sendPacket({
        type: "launchPowerup", shotId: bulletSprite.shotId,
      });
      bulletSprite.setPowerup(this.user.powerups[this.user.numPowerups]);
      this.user.powerups[this.user.numPowerups] = null;
      if (bulletSprite.powerupType == 18) {
        bulletSprite.upgradeLevel = 2;
      }
      bulletSprite.setVelocity(
        Math.cos(this.radAngle) * 10 + this.vx,
        Math.sin(this.radAngle) * 10 + this.vy,
      );
      bulletSprite.addSelf();
      this.lastShotCycle = this.spriteCycle + this.shotDelay;
    }
  }

  passOnPowerup(powerupNum) {
    if (this.specialType == 3 && powerupNum == 6 && this.heatSeekerRounds < 3) {
      this.heatSeekerRounds = 3;
      return false;
    }
    return true;
  }

  // Flash borrows movement and weapons, never the other hull's health.
  setForm(index) {
    this.form = index;
    const data = UserSprite.fighterData[index];
    this.rPoly = new RotationalPolygon(UserSprite.shipShapes[index]);
    this.rotate(0);
    this.dRotate = data.dRotate;
    this.maxThrust = data.maxThrust;
    this.thrust = data.thrust;
    this.thrustUpgradeStatus = data.thrustUpgrade;
    this.retros = data.thrustUpgrade > 0;
    this.setShot(data.shotUpgrade);
    this.maxShotUpgrade = this.maxThrustUpgrade = true;
    this.getShapeRect();
  }

  specialLabel() {
    switch (this.specialType) {
      case 1: return this.health > UserSprite.TURTLE_COST ? "Cannon" : "Low armor";
      case 2: return this.form === 0 ? "Tank" : "Squid";
      case 3: return "Missiles " + this.heatSeekerRounds;
      case 4: return this.isFiringAttractor ? "Field on" : "Field";
    }
  }

  updateSpecial() {
    const pressed = this.specialPressed;
    this.specialPressed = false;
    this.isFiringAttractor = false;
    if (this.isUnderEMPEffect || this.spriteCycle < this.specialReadyAt) return;
    if (this.specialType === 4 && (this.specialHeld || pressed)) {
      this.isFiringAttractor = true;
      for (const target of this.game.badGuys.values()) {
        const pickup = target.spriteName === "pup";
        if (target.shouldRemoveSelf || (!pickup && target.indestructible)) continue;
        const dx = target.x - this.x, dy = target.y - this.y;
        const distance = Math.hypot(dx, dy);
        if (!distance || distance > UserSprite.FIELD_RADIUS) continue;
        const speed = pickup ? -6 : 6;
        target.setVelocity(speed * dx / distance, speed * dy / distance);
      }
    } else if (pressed && this.specialType === 1 && this.health > UserSprite.TURTLE_COST) {
      this.game.clearScreen();
      this.changeHealth(-UserSprite.TURTLE_COST);
      this.game.sendState();
      this.specialReadyAt = this.spriteCycle + UserSprite.TURTLE_COOLDOWN;
    } else if (pressed && this.specialType === 2) {
      this.setForm(this.form === 0 ? 2 : 0);
      this.specialReadyAt = this.spriteCycle + UserSprite.SHIFT_COOLDOWN;
    } else if (pressed && this.specialType === 3 && this.heatSeekerRounds > 0) {
      const x = this.x + 200 * Math.cos(this.radAngle);
      const y = this.y + 200 * Math.sin(this.radAngle);
      for (let i = 0; i < UserSprite.SALVO_SIZE; i++) {
        const missile = new HeatSeekerMissile(this.x, this.y, this.game);
        missile.setGood(x, y, i * 2 * Math.PI / UserSprite.SALVO_SIZE);
        missile.setUser(this.user.userId);
        missile.addSelf();
      }
      this.heatSeekerRounds--;
      this.specialReadyAt = this.spriteCycle + UserSprite.SALVO_COOLDOWN;
    }
  }

  fireTrackingCannons() {
    let nearest = null;
    let best = Infinity;
    for (const target of this.game.badGuys.values()) {
      if (!target.inView || target.indestructible || target.shouldRemoveSelf ||
          target.spriteName === "pup") continue;
      const distance = (target.x - this.x) ** 2 + (target.y - this.y) ** 2;
      if (distance < best) {
        best = distance;
        nearest = target;
      }
    }
    if (!nearest) return;
    const angle = Math.atan2(nearest.y - this.y, nearest.x - this.x);
    for (let i = 0; i < this.trackingCannons && this.game.nBullets < this.maxShots; i++) {
      this.fireBulletAngle(angle + (i - (this.trackingCannons - 1) / 2) * 0.06, true);
    }
  }

  activateEMP() {
    this.isUnderEMPEffect = true;
    this.cyclesLeftUnderEMP = 150;
    this.empType = WHUtil.randInt(3);
  }

  // called every cycle to execute the behavior of the user's ship
  behave() {
    if (this.shieldCyclesLeft > 0) {
      this.shieldCyclesLeft--;
      this.indestructible = true;
    } else {
      this.indestructible = false;
    }
    super.behave();
    if (this.isUnderEMPEffect && --this.cyclesLeftUnderEMP <= 0) this.isUnderEMPEffect = false;
    if (this.specialType === 3 && this.game.getTimeElapsed() >= this.nextHSRegen) {
      this.heatSeekerRounds = Math.min(3, this.heatSeekerRounds + 1);
      this.nextHSRegen += UserSprite.HEAT_SEEKER_REGEN_MS;
    }
    this.updateSpecial();
    const weaponsReady = !this.isFiringAttractor;
    if (weaponsReady && this.trackingCannons && this.spriteCycle >= this.nextTrackingShot) {
      this.fireTrackingCannons();
      this.nextTrackingShot = this.spriteCycle + this.trackingFiringRate;
    }

    // check if the user is rotating
    if (this.isRotating) {
      this.rotate(this.dRotate);
      this.isRotating = false;
    }

    if (this.thrustOn && !this.isFiringAttractor) {
      this.thrustCount++;
      this.handleThrust();
      this.emitThrust();
    } else {
      this.thrustCount = 0;
      this.thrustOn = false;
    }
    if (this.retros && !this.thrustOn && !this.isUnderEMPEffect) {
      this.decel(0.995);
    }

    if (!weaponsReady) this.queuedShots = 0;
    if (weaponsReady) {
      if (this.queuedShots > 0 && this.lastShotCycle < this.spriteCycle) {
        this.queuedShots--;
        this.firePowerup();
        this.game.sendState();
      }
      if (
        this.firePrimaryWeapon &&
        this.lastShotCycle < this.spriteCycle &&
        this.game.nBullets < this.maxShots
      ) {
        this.fireBullet();
        this.firePrimaryWeapon = false;
      }
    }
  }

  // get the view box location for the user
  // this is the upper left of the viewing rectangle
  getViewportRect() {
    const { width, height } = this.game.viewport;
    this.game.viewportRect.setBounds(this.x - width / 2, this.y - height / 2, width, height);
    return this.game.viewportRect;
  }
}

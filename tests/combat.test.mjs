import test from "node:test";
import assert from "node:assert/strict";
import { Rectangle } from "../Rectangle.js";
import { SpriteColors } from "../SpriteColors.js";
import { WHUtil } from "../WHUtil.js";
import { UserSprite } from "../sprites/UserSprite.js";
import { PowerupSprite } from "../sprites/PowerupSprite.js";
import { ScarabSprite } from "../sprites/ScarabSprite.js";
import { GunshipSprite } from "../sprites/GunshipSprite.js";
import { MineLayerSprite } from "../sprites/MineLayerSprite.js";
import { EMPSprite } from "../sprites/EMPSprite.js";
import { PortalBeamSprite } from "../sprites/PortalBeamSprite.js";

function match() {
  const user = { userId: 1, slot: 0 };
  const game = {
    getTimeElapsed: () => 0,
    user, colors: new SpriteColors(), world: { width: 1600, height: 1200 },
    gameNetLogic: { userId: 1, clientUserManager: { users: new Map([[1, user]]) } },
    allSprites: new Map(), badGuys: new Map(), goodGuys: new Map(),
  };
  const ship = user.userSprite = new UserSprite(500, 500, 1, game);
  const portal = { x: 100, y: 100, user: { userId: "opponent" }, slot: 1, color: "red" };
  return { game, ship, portal };
}

test("Scarabs pursue distant pickups and retarget on the 50th tick", () => {
  const { game, portal } = match();
  const far = new PowerupSprite(1100, 100, game, 14);
  far.addSelf();
  const scarab = new ScarabSprite(100, 100, game, portal);
  scarab.behave();
  assert.equal(far.x, 1100);
  assert.equal(far.shouldRemoveSelf, false);
  assert.ok(scarab.vx > 0);
  const near = new PowerupSprite(250, 100, game, 8);
  near.addSelf();
  scarab.spriteCycle = 48;
  scarab.behave();
  assert.equal(scarab.trackingSprite, far);
  scarab.behave();
  assert.equal(scarab.trackingSprite, near);
  near.killSelf();
  scarab.behave();
  assert.equal(scarab.trackingSprite, far);
});

test("only one Scarab can collect a pickup, even before Map cleanup", () => {
  const { game, portal } = match();
  const pickup = new PowerupSprite(120, 100, game, 14);
  pickup.addSelf();
  const first = new ScarabSprite(100, 100, game, portal);
  const second = new ScarabSprite(100, 100, game, portal);
  first.behave();
  second.behave();
  assert.equal(first.storedSprite, pickup);
  assert.equal(second.trackingSprite, null);
  const deliveries = [];
  game.addIncomingPowerup = (...args) => deliveries.push(args);
  first.behave();
  assert.deepEqual(deliveries, [[portal, 14, "opponent", 0]]);
});

test("coincident lead points keep both gunship projectiles finite", () => {
  const { game, ship } = match();
  const enemy = new GunshipSprite(ship.x, ship.y, game);
  enemy.spriteCycle = 39;
  enemy.inView = true;
  enemy.behave();
  assert.equal(game.badGuys.size, 2);
  for (const shot of game.badGuys.values()) {
    shot.behave();
    assert.ok([shot.x, shot.y, shot.vx, shot.vy].every(Number.isFinite));
  }
  assert.equal(WHUtil.scaleVector(0, 0), 0);
  assert.equal(WHUtil.scaleVector(3, 4), 0.6);
});

test("gunship pursues, strafes a flank, retreats and switches sides", () => {
  const { game, ship } = match();
  const enemy = new GunshipSprite(900, 500, game);
  enemy.rightSeeker = true;
  enemy.behave();
  assert.equal(enemy.mode, "pursue");
  enemy.setLocation(750, 500);
  enemy.behave();
  assert.equal(enemy.mode, "strafe");
  enemy.behave();
  assert.equal(enemy.mode, "strafe");
  enemy.setLocation(ship.x + enemy.strafeOffsetX, ship.y + enemy.strafeOffsetY);
  enemy.behave();
  assert.equal(enemy.mode, "retreat");
  enemy.setLocation(1000, 500);
  enemy.behave();
  assert.equal(enemy.mode, "pursue");
  assert.equal(enemy.rightSeeker, false);
});

test("one EMP applies once and expires 150 ticks after contact", () => {
  const { game, ship, portal } = match();
  const pulse = new EMPSprite(portal, game);
  while (!pulse.stage) pulse.behave();
  pulse.behave();
  assert.equal(ship.cyclesLeftUnderEMP, 150);
  for (let i = 0; i < 149; i++) {
    ship.behave();
    if (!pulse.shouldRemoveSelf) pulse.behave();
  }
  assert.equal(ship.cyclesLeftUnderEMP, 1);
  ship.behave();
  assert.equal(ship.isUnderEMPEffect, false);
});

test("beam ignores charging, hits along its finite width and follows the portal", () => {
  const { game, portal, ship } = match();
  const beam = new PortalBeamSprite(portal, game);
  beam.attackAngle = beam.beamDirection = 0;
  ship.setLocation(500, 100);
  for (let tick = 0; tick < PortalBeamSprite.CHARGE_TICKS; tick++) {
    beam.behave();
    assert.equal(beam.isCollision(ship), false);
  }
  beam.behave();
  assert.equal(beam.isCollision(ship), true);
  const point = (x, y) => beam.isCollision({
    shapeType: 0, shapeRect: new Rectangle(x, y, 0, 0),
  });
  assert.equal(point(99, 100), false);
  assert.equal(point(1300, 120), true);
  assert.equal(point(1301, 100), false);
  assert.equal(point(600, 121), false);
  portal.x = 300;
  beam.attackAngle = Math.PI / 4;
  beam.behave();
  assert.equal(point(600, 400), true);
  assert.equal(point(600, 440), false);
  portal.shouldRemoveSelf = true;
  assert.equal(point(600, 400), false);
  beam.behave();
  assert.equal(beam.shouldRemoveSelf, true);
});

test("mine layers reuse their local octagon while collision bounds move", () => {
  const { game } = match();
  const layer = new MineLayerSprite(100, 200, game);
  const polygon = layer.polygon;
  layer.directionalCycles = 100;
  layer.vx = 5;
  for (let i = 0; i < 10; i++) layer.behave();
  assert.equal(layer.polygon, polygon);
  assert.equal(layer.getShapeRect().x, 115);
});

test("a mine inherits its layer's original identity even after the slot changes", () => {
  const { game } = match();
  game.room = { userIds: [1, "original"] };
  game.gameNetLogic.clientUserManager.users.set("original", { slot: 1 });
  const layer = new MineLayerSprite(100, 200, game);
  layer.setUser("original");
  game.room.userIds[1] = "replacement";
  game.gameNetLogic.clientUserManager.users.delete("original");
  layer.directionalCycles = 100;
  layer.spriteCycle = 49;
  layer.behave();
  const [mine] = game.badGuys.values();
  assert.equal(mine.ownerId, "original");
  assert.equal(mine.slot, 1);
  assert.equal(mine.color, layer.color);
  assert.equal(mine.attackerSlot(), null);
});

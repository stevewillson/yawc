import test from "node:test";
import assert from "node:assert/strict";
import { ClientUser } from "../ClientUser.js";
import { Rectangle } from "../Rectangle.js";
import { BulletSprite } from "../sprites/BulletSprite.js";
import { HeatSeekerMissile } from "../sprites/HeatSeekerMissile.js";
import { NukeSprite } from "../sprites/NukeSprite.js";
import { Game } from "../Game.js";
import { SpriteColors } from "../SpriteColors.js";
import { Sprite } from "../sprites/Sprite.js";
import { UserSprite } from "../sprites/UserSprite.js";
import { PortalSprite } from "../sprites/PortalSprite.js";
import { PowerupSprite } from "../sprites/PowerupSprite.js";
import { ExplosionSprite } from "../sprites/ExplosionSprite.js";
import { ShrapnelSprite } from "../sprites/ShrapnelSprite.js";
import { ThrustSprite } from "../sprites/ThrustSprite.js";

function match(type = 1) {
  const user = { userId: 1, slot: 0, powerups: [6, 7, 8, 9, 10], numPowerups: 5 };
  const users = new Map([[1, user]]);
  const game = Object.assign(Object.create(Game.prototype), {
    user, cycle: 0, input: {}, mode: "playing", colors: new SpriteColors(),
    world: { width: 1600, height: 1200 }, orbitDistance: 240,
    gameNetLogic: { userId: 1, clientUserManager: { users } },
    nBullets: 0, allSprites: new Map(), goodGuys: new Map(), badGuys: new Map(),
    sendState() {}, checkSidebar() {}, room: { userIds: [1] },
  });
  const ship = user.userSprite = new UserSprite(500, 500, type, game);
  ship.addSelf();
  return { game, user, users, ship };
}

function key(code, repeat = false) {
  return { code, repeat, target: {}, preventDefault() { this.prevented = true; } };
}

test("a held F fires once, quick taps survive keyup and blur cancels pending shots", () => {
  const { game, user } = match();
  game.onkeydown(key("KeyF"));
  for (let i = 0; i < 60; i++) {
    game.onkeydown(key("KeyF", true));
    game.update();
  }
  assert.equal(user.numPowerups, 4);
  game.onkeyup(key("KeyF"));
  game.onkeydown(key("KeyF"));
  game.onkeyup(key("KeyF"));
  game.update();
  assert.equal(user.numPowerups, 3);
  game.onkeydown(key("KeyF"));
  game.onkeydown(key("ArrowUp"));
  game.releaseControls();
  for (let i = 0; i < 15; i++) game.update();
  assert.equal(user.numPowerups, 3);
  assert.equal(user.userSprite.vx, 0);
  for (const e of [key("Tab"), { ...key("KeyF"), ctrlKey: true },
    { ...key("Space"), target: { closest: () => true } }]) {
    game.onkeydown(e);
    assert.ok(!e.prevented);
  }
});

test("warp and orbit keep bounds centered and deliver simultaneous attacks in order", () => {
  const { game, user } = match();
  const portal = new PortalSprite(0, game, user);
  const delivered = [];
  portal.genNuke = () => delivered.push(14);
  portal.genMines = () => delivered.push(8);
  for (const type of [14, 8, 14]) portal.genBadPowerupEffect(type, 1, 0);
  for (let tick = 1; tick <= 100; tick++) {
    portal.behave();
    const rect = portal.shapeRect;
    assert.equal(rect.x + rect.width / 2, portal.x);
    assert.equal(rect.y + rect.height / 2, portal.y);
    assert.deepEqual(delivered, tick < 30 ? [] : [14, 8, 14]);
  }
  assert.equal(portal.warpingIn, false);
});

test("spawn selection excludes teammates, spectators and eliminated users", () => {
  const { game, users } = match();
  game.room = { isTeamRoom: true, userIds: [1, null, 2, 3, 4] };
  game.teamId = 1;
  users.set(2, { teamId: 1, isPlaying: () => true, portalSprite: {} });
  users.set(3, { teamId: 2, isPlaying: () => false, portalSprite: {} });
  assert.equal(game.randomOpponentPortal(), null);
  const portal = {};
  users.set(4, { teamId: 2, isPlaying: () => true, portalSprite: portal });
  assert.equal(game.randomOpponentPortal(), portal);
});

test("effects age once and thrust trails spawn without drawing", () => {
  const { game } = match();
  const blast = new ExplosionSprite(200, 200, game);
  blast.setPowerupExplosion();
  for (const effect of [blast, new ShrapnelSprite(200, 200, game, 3),
    new ThrustSprite(200, 200, game)]) {
    effect.behave();
    assert.equal(effect.spriteCycle, 1);
  }
  game.onkeydown(key("ArrowUp"));
  game.update();
  assert.ok([...game.allSprites.values()].some(s => s instanceof ThrustSprite));
});

test("Turtle only clears visible enemies and cannot spend its last armor", () => {
  const { game, ship } = match(4);
  const enemy = new Sprite(10, 10, game);
  const hidden = new Sprite(20, 20, game);
  enemy.inView = true;
  game.badGuys.set(1, enemy);
  game.badGuys.set(2, hidden);
  ship.specialPressed = true;
  ship.behave();
  assert.ok(enemy.shouldRemoveSelf && !hidden.shouldRemoveSelf);
  const health = ship.health;
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.health, health);
  ship.spriteCycle += UserSprite.TURTLE_COOLDOWN;
  ship.health = 1;
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.health, 1);
});

test("Flash alternates hulls with a cooldown and preserves damage", () => {
  const { ship } = match(5);
  ship.health = 80;
  assert.equal(ship.form, 0);
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.form, 2);
  assert.equal(ship.maxThrust, UserSprite.fighterData[2].maxThrust);
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.form, 2);
  ship.spriteCycle += UserSprite.SHIFT_COOLDOWN;
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.form, 0);
  assert.equal(ship.health, 80);
});

test("Hunter launches a bounded salvo, consumes a round and can refill", () => {
  const { game, ship } = match(6);
  ship.specialPressed = true;
  ship.behave();
  assert.equal(ship.heatSeekerRounds, 2);
  const missiles = [...game.goodGuys.values()].filter(s => s.isHeatSeeker);
  assert.equal(missiles.length, 17);
  for (const missile of missiles) {
    for (let i = 0; i < 240; i++) missile.behave();
    assert.ok(missile.shouldRemoveSelf && Number.isFinite(missile.x));
  }
  assert.equal(ship.passOnPowerup(6), false);
  assert.equal(ship.heatSeekerRounds, 3);
});

test("Flagship attracts pickups and repels enemies while disabling thrust and fire", () => {
  const { game, ship } = match(7);
  const pickup = new PowerupSprite(550, 500, game, 6);
  const enemy = new Sprite(600, 500, game);
  game.badGuys.set(1, pickup);
  game.badGuys.set(2, enemy);
  enemy.inView = true;
  ship.spriteCycle = 20;
  ship.specialHeld = ship.thrustOn = ship.firePrimaryWeapon = true;
  ship.behave();
  assert.ok(pickup.vx < 0 && enemy.vx > 0);
  assert.equal(ship.vx, 0);
  assert.equal(game.nBullets, 0);
  ship.specialHeld = false;
  ship.firePrimaryWeapon = false;
  ship.behave();
  assert.equal(game.nBullets, 2);
});

test("Rabbit fires at visible hostiles on its own tracking cadence", () => {
  const { game, ship } = match(3);
  const target = new Sprite(500, 550, game);
  target.inView = true;
  game.badGuys.set(1, target);
  for (let i = 0; i < ship.trackingFiringRate; i++) ship.behave();
  assert.equal(game.nBullets, 1);
  assert.equal(ship.lastShotCycle, 0);
  assert.ok([...game.goodGuys.values()].some(s => s.vy > 0));
});

test("every supported attack creates sprites with finite positions", () => {
  for (let type = 6; type <= 19; type++) {
    const { game, users } = match();
    const opponent = { userId: 2, slot: 1, color: "yellow", isPlaying: () => true };
    users.set(2, opponent);
    game.room.userIds.push(2);
    game.gameNetLogic.clientRoomManager = { getRoomById: () => game.room };
    const portal = opponent.portalSprite = new PortalSprite(0, game, opponent);
    portal.addSelf();
    portal.genBadPowerupEffect(type, 2, 0);
    for (let i = 0; i < 100; i++) {
      game.cycle++;
      game.doBehavior();
      if (game.cycle === PortalSprite.ATTACK_DELAY) {
        assert.ok(game.allSprites.size > 2, "missing attack " + type);
      }
      for (const sprite of game.allSprites.values()) {
        sprite.inView = true;
        assert.ok(Number.isFinite(sprite.x + sprite.y), "attack " + type);
      }
    }
  }
});

test("enemy hits publish final health once per tick, including unattributed hits", () => {
  const { game, user, ship } = match(6);
  const packets = [];
  delete game.sendState;
  user.getUserState = ClientUser.prototype.getUserState;
  game.gameNetLogic.network = { sendPacket: packet => packets.push(packet) };
  for (let i = 0; i < 2; i++) {
    const shot = new BulletSprite(ship.x, ship.y, game, 10, 5, "red", 1);
    shot.setSentByEnemy(1, 12);
    shot.addSelf();
  }
  game.update();
  assert.equal(ship.health, ship.MAX_HEALTH - 20);
  game.update();
  assert.equal(packets.length, 1);
  assert.equal(packets[0].healthPercent, 100 * ship.health / ship.MAX_HEALTH);
});

test("a wormhole absorbs a bullet once and preserves its impact effect", () => {
  const { game, user } = match();
  const portal = new PortalSprite(0, game, user);
  portal.addSelf();
  const shot = new BulletSprite(portal.x, portal.y, game, 10, 5, "red", 2);
  shot.addSelf();
  let hits = 0;
  shot.setCollided = function (target) {
    hits++;
    BulletSprite.prototype.setCollided.call(this, target);
  };
  game.doCollisions();
  assert.equal(hits, 1);
  assert.equal(portal.damageTaken, 10);
  assert.equal(shot.shouldRemoveSelf, true);
  assert.ok([...game.allSprites.values()].some(s => s instanceof ExplosionSprite));
});

test("a Hunter salvo cannot charge or reset a wormhole pickup", () => {
  const { game, user } = match();
  const portal = new PortalSprite(0, game, user);
  portal.addSelf();
  portal.damageTaken = 149;
  for (let i = 0; i < UserSprite.SALVO_SIZE; i++) {
    const missile = new HeatSeekerMissile(portal.x, portal.y, game);
    missile.setGood(portal.x, portal.y, i);
    missile.addSelf();
  }
  game.doCollisions();
  assert.equal(portal.damageTaken, 149);
  assert.equal(game.badGuys.size, 1);
  for (const sprite of game.goodGuys.values()) {
    if (sprite.isHeatSeeker) assert.ok(sprite.shouldRemoveSelf);
  }
});

test("a remote elimination refreshes both opponent rows on the next render", () => {
  const { game, users } = match();
  game.room = { userIds: [1, 2, 3], getUserId(slot) { return this.userIds[slot]; } };
  game.gameNetLogic.clientRoomManager = { getRoomById: () => game.room };
  const rows = [];
  for (const id of [2, 3]) {
    users.set(id, { userHeight: 50, draw() { rows.push(id); } });
  }
  game.draw = game.drawUserBar = () => {};
  game.otherStatusContext = { save() {}, translate() {}, restore() {} };
  game.refreshOtherBar = false;
  game.handleGamePacket({ type: "userDestroyed", destroyedUserId: 2, killerSlot: 2, killCount: 4 });
  game.render();
  assert.deepEqual(rows, [2, 3]);
  assert.equal(users.get(2).healthPercent, 0);
  assert.equal(users.get(3).kills, 4);
});

test("portal arrows follow all four viewport edges and stay hidden inside", () => {
  const { game, ship, users } = match();
  game.viewport = { width: 960, height: 640 };
  game.viewportRect = new Rectangle();
  game.gameNetLogic.clientRoomManager = { getRoomById: () => ({ userIds: [2] }) };
  const portal = {};
  users.set(2, { isPlaying: () => true, portalSprite: portal });
  let strokes = 0;
  const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() { strokes++; } };
  for (const [dx, dy, expected] of [[0, 0, 0], [480, 320, 0], [481, 0, 1],
    [-481, 0, 1], [0, 321, 1], [0, -321, 1]]) {
    strokes = 0;
    portal.x = ship.x + dx;
    portal.y = ship.y + dy;
    game.drawPointers(ctx, ship.getViewportRect());
    assert.equal(strokes, expected);
  }
});

test("contact and timed nuke blasts hit the ship once despite overlapping rings", () => {
  for (const distance of [0, 20]) {
    const { game, ship } = match(6);
    const nuke = new NukeSprite(ship.x + distance, ship.y, game);
    nuke.slot = 1;
    nuke.addSelf();
    if (distance === 0) game.doCollisions();
    else {
      game.cycle = 480;
      game.update();
    }
    assert.equal(nuke.mode, "detonate");
    assert.equal(ship.health, ship.MAX_HEALTH);
    game.update();
    assert.equal(ship.health, ship.MAX_HEALTH - 39.6);
    for (let i = 0; i < 35; i++) game.update();
    assert.equal(ship.health, ship.MAX_HEALTH - 39.6);
    assert.equal(game.badGuys.has(nuke.spriteId), false);
  }
});

test("rapid taps survive cooldown, respect stock and never spend future pickups", () => {
  const { game, user, ship } = match();
  const press = () => {
    game.onkeydown(key("KeyF"));
    game.onkeyup(key("KeyF"));
  };
  for (let i = 0; i < 3; i++) {
    press();
    game.update();
  }
  for (let i = 0; i < 60; i++) game.update();
  assert.equal(user.numPowerups, 2);
  for (let i = 0; i < 10; i++) press();
  assert.equal(ship.queuedShots, 2);
  for (let i = 0; i < 60; i++) game.update();
  assert.equal(user.numPowerups, 0);
  press();
  user.powerups[0] = 7;
  user.numPowerups = 1;
  game.update();
  assert.equal(user.numPowerups, 1);
  press();
  game.releaseControls();
  assert.equal(ship.queuedShots, 0);
});

test("missed powerups retire the same launch recorded before the state update", () => {
  const { game, user } = match();
  const packets = [];
  delete game.sendState;
  user.getUserState = ClientUser.prototype.getUserState;
  game.gameNetLogic.network = { sendPacket: packet => packets.push(packet) };
  game.onkeydown(key("KeyF"));
  game.update();
  const shot = [...game.goodGuys.values()].find(s => s.isPowerup);
  shot.removeSelf();
  assert.deepEqual(packets.map(p => p.type), ["launchPowerup", "userState", "discardPowerup"]);
  assert.equal(packets[0].shotId, packets[2].shotId);
  assert.equal(packets[1].numPowerups, 4);
});

test("the start packet resolves late local choices and stale remote hulls", () => {
  const { game, users, user, ship } = match();
  Object.setPrototypeOf(user, ClientUser.prototype);
  const other = new ClientUser(game.gameNetLogic);
  Object.assign(other, { userId: 2, slot: 1, shipType: 1, gameOver: true });
  users.set(2, other);
  game.room.userIds.push(2);
  game.gameNetLogic.clientRoomManager = { getRoomById: () => game.room };
  game.userShipType = user.shipType = 1;
  game.handleGamePacket({ type: "startGame", teams: [0, 0], shipTypes: [4, 6] });
  assert.equal(user.userSprite.shipSelect, 4);
  assert.equal(game.goodGuys.has(ship.spriteId), false);
  assert.equal(other.shipType, 6);
  assert.equal(other.gameOver, false);
  assert.ok(game.refreshAll && game.refreshOtherBar);
});

test("centered text uses the logical center of the supplied element", () => {
  const calls = [];
  const ctx = { fillText: (...args) => calls.push(args) };
  Game.prototype.drawCenteredText2(ctx, "Gold", 44, 35, 100);
  assert.equal(ctx.textAlign, "center");
  assert.deepEqual(calls, [["Gold", 85, 44]]);
});

test("projectiles retain their original owner and never credit a replacement", () => {
  for (const kind of ["computer", "player", "disconnected", "replacement"]) {
    const { game, users, ship } = match();
    const deaths = [];
    game.sendUserDestroyed = slot => deaths.push(slot);
    const events = [];
    game.sendEvent = text => events.push(text);
    game.room.getUser = slot => game.room.userIds[slot];
    const enemy = new Sprite(1, 2, game);
    if (kind !== "computer") {
      users.set("pilot", { slot: 1 });
      game.room.userIds[1] = "pilot";
      enemy.setUser("pilot");
    }
    const bullet = new BulletSprite(0, 0, game, 1000, 3, enemy.color, 1);
    bullet.setSentByEnemy(enemy, 15);
    if (kind === "disconnected" || kind === "replacement") {
      users.delete("pilot");
      game.room.userIds[1] = kind === "replacement" ? "new" : null;
    }
    ship.setCollided(bullet);
    const count = game.allSprites.size;
    ship.setCollided(bullet);
    assert.deepEqual(deaths, [kind === "player" ? 1 : null]);
    if (kind === "computer") assert.deepEqual(events, ["killed by COMPUTER"]);
    if (kind === "player") assert.deepEqual(events, ["killed by pilot"]);
    if (kind === "replacement") assert.ok(!events.includes("killed by new"));
    assert.equal(game.allSprites.size, count);
    assert.equal(bullet.slot, kind === "computer" ? 8 : 1);
    assert.equal(bullet.ownerId, kind === "computer" ? null : "pilot");
  }
});

test("unknown owners use a safe palette and repeated bullet removal is harmless", () => {
  const { game } = match();
  const bullet = new BulletSprite(0, 0, game, 1, 3, "red", 2);
  bullet.setUser("departed");
  assert.equal(bullet.slot, 8);
  assert.equal(bullet.ownerId, null);
  const packets = [];
  game.gameNetLogic.network = { sendPacket: p => packets.push(p) };
  bullet.shotId = 3;
  bullet.addSelf();
  bullet.removeSelf();
  bullet.removeSelf();
  assert.equal(game.nBullets, 0);
  assert.deepEqual(packets, [{ type: "discardPowerup", shotId: 3 }]);
});

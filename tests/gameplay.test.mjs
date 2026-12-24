import { SHIP_COUNT } from "../ShipType.js";
import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../Game.js";
import { ClientUser } from "../ClientUser.js";
import { Rectangle } from "../Rectangle.js";
import { Polygon } from "../Polygon.js";
import { Sprite } from "../sprites/Sprite.js";
import { UserSprite } from "../sprites/UserSprite.js";
import { NukeSprite } from "../sprites/NukeSprite.js";
import { SpriteColors } from "../SpriteColors.js";

function fixture() {
  const users = new Map();
  return Object.assign(Object.create(Game.prototype), {
    cycle: 0, colors: new SpriteColors(), world: { width: 800, height: 600 },
    gameNetLogic: { clientUserManager: { users }, userId: 1 },
    badGuys: new Map(), allSprites: new Map(),
  });
}

function shape(x, y, points) {
  const sprite = new Sprite(x, y, fixture());
  sprite.shapeType = 1;
  sprite.polygon = new Polygon(points.map(p => p[0]), points.map(p => p[1]), points.length);
  return sprite;
}

test("crossing rectangles, containment, edge contact and separation", () => {
  const bar = new Rectangle(0, 4, 10, 2);
  const cross = new Rectangle(4, 0, 2, 10);
  assert.ok(bar.intersects(cross) && cross.intersects(bar));
  assert.ok(bar.intersects(new Rectangle(2, 4, 1, 1)));
  assert.ok(bar.intersects(new Rectangle(10, 6, 3, 3)));
  assert.equal(bar.intersects(new Rectangle(10.01, 4, 1, 1)), false);
});

test("concave polygons exclude their notch and include boundary points", () => {
  const l = shape(100, 200, [[0, 0], [8, 0], [8, 2], [2, 2], [2, 8], [0, 8]]);
  assert.ok(l.polygon.contains(2, 5));
  assert.ok(l.polygon.contains(0, 0));
  assert.ok(l.polygon.contains(1, 6));
  assert.equal(l.polygon.contains(5, 5), false);
  const shot = new Sprite(105, 205, fixture());
  shot.shapeRect.setBounds(104, 204, 2, 2);
  assert.equal(l.isCollision(shot), false);
  assert.equal(shot.isCollision(l), false);
  shot.shapeRect.setLocation(102, 204);
  assert.ok(shot.isCollision(l));
});

test("world bounds and visibility checks never move local vertices", () => {
  const points = [[0, 0], [10, 0], [0, 10]];
  const a = shape(100, 100, points);
  const b = shape(100, 100, points);
  assert.ok(a.isCollision(b));
  assert.deepEqual(a.getShapeRect(), new Rectangle(100, 100, 10, 10));
  assert.ok(b.inViewingRect(new Rectangle(108, 108, 5, 5)));
  assert.ok(a.isCollision(b));
  assert.deepEqual(a.polygon.bounds, new Rectangle(0, 0, 10, 10));
  b.setLocation(108, 108);
  assert.equal(a.isCollision(b), false);
  b.setLocation(105, 105);
  assert.ok(a.isCollision(b) && b.isCollision(a));
});

test("crossing edges hit even when neither shape contains a vertex", () => {
  const a = shape(50, 50, [[-10,-1], [10,-1], [10,1], [-10,1]]);
  const b = shape(50, 50, [[-1,-10], [1,-10], [1,10], [-1,10]]);
  assert.ok(a.isCollision(b) && b.isCollision(a));
  const rect = new Sprite(50, 50, fixture());
  rect.shapeRect.setBounds(49, 40, 2, 20);
  assert.ok(a.isCollision(rect) && rect.isCollision(a));
});

test("Hunter regenerates one round per 20 simulation seconds up to three", () => {
  const game = fixture();
  const hunter = new UserSprite(100, 100, 6, game);
  hunter.heatSeekerRounds = 1;
  for (const [cycle, rounds] of [[1199, 1], [1200, 2], [2399, 2], [2400, 3], [3600, 3]]) {
    game.cycle = cycle;
    hunter.behave();
    assert.equal(hunter.heatSeekerRounds, rounds);
  }
});

test("nuke countdown starts on deployment and advances only with simulation", () => {
  const game = fixture();
  const nuke = new NukeSprite(100, 100, game);
  game.cycle = 600;
  nuke.addSelf();
  game.cycle = 1079;
  nuke.behave();
  assert.equal(nuke.mode, "countdown");
  game.cycle++;
  nuke.behave();
  assert.equal(nuke.mode, "detonate");
});

test("attack deadlines survive checks, renew independently and reset in place", () => {
  const user = new ClientUser({});
  const rows = user.powerupTimeouts.slice();
  user.trackAttack(14, 0);
  user.trackAttack(18, 0);
  user.trackAttack(14, 500);
  user.refresh = false;
  assert.equal(user.timeoutAttacks(9999), false);
  assert.equal(user.refresh, false);
  assert.equal(user.timeoutAttacks(10000), true);
  assert.equal(user.refresh, true);
  assert.equal(user.timeoutAttacks(10001), false);
  assert.equal(user.timeoutAttacks(10500), true);
  user.trackAttack(14, 10500);
  user.resetPowerups();
  assert.equal(user.timeoutAttacks(30000), false);
  rows.forEach((row, i) => assert.equal(row, user.powerupTimeouts[i]));
});

test("every ship draws its collision polygon without changing heading or bounds", () => {
  const game = fixture();
  game.gameNetLogic.clientUserManager.users.set(1, { slot: 0 });
  game.drawTeamShape = () => {};
  const points = [];
  const ctx = {
    fillText() {}, beginPath() {}, closePath() {}, stroke() {}, translate() {}, strokeRect() {}, fillRect() {},
    moveTo(x, y) { points.push([x, y]); },
    lineTo(x, y) { points.push([x, y]); },
  };
  assert.equal(SHIP_COUNT, UserSprite.fighterData.length);
  for (let type = 0; type < SHIP_COUNT; type++) {
    const ship = new UserSprite(100, 100, type, game);
    for (const turn of [0, 90, -43, 360]) {
      ship.rotate(turn);
      const hull = ship.getPolygon();
      const bounds = { ...ship.getShapeRect() };
      points.length = 0;
      ship.drawSelf(ctx);
      assert.equal(ship.getPolygon(), hull);
      assert.deepEqual({ ...ship.getShapeRect() }, bounds);
      assert.equal(points.length, hull.npoints);
      const angle = ship.radAngle + Math.PI / 2;
      for (const [i, [x, y]] of UserSprite.shipShapes[ship.form ?? type].entries()) {
        assert.deepEqual(points[i], [hull.xpoints[i], hull.ypoints[i]]);
        assert.ok(Math.abs(points[i][0] - (x * Math.cos(angle) - y * Math.sin(angle))) < 1e-8);
        assert.ok(Math.abs(points[i][1] - (x * Math.sin(angle) + y * Math.cos(angle))) < 1e-8);
      }
    }
  }
});

test("invalid ship selections cannot index missing artwork", () => {
  const user = new ClientUser({});
  for (const shipType of [-1, 8, 10, 0.5, "1", null, undefined]) {
    user.joinRoom("room", 0, shipType, 0);
    assert.equal(user.shipType, 0);
    user.readState({ shipType: 7 });
    user.readState({ shipType });
    assert.equal(user.shipType, 7);
    assert.equal(new UserSprite(0, 0, shipType, fixture()).shipSelect, 0);
  }
});

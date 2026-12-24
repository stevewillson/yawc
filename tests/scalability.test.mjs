import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../Game.js";
import { Polygon } from "../Polygon.js";
import { Rectangle } from "../Rectangle.js";
import { Sprite } from "../sprites/Sprite.js";
import { PortalSprite } from "../sprites/PortalSprite.js";
import { NukeSprite } from "../sprites/NukeSprite.js";

function square(x, y) {
  return Object.assign(Object.create(Sprite.prototype), {
    x, y, shapeType: 1, shapeRect: new Rectangle(x - 5, y - 5, 10, 10),
    polygon: new Polygon([-5, 5, 5, -5], [-5, -5, 5, 5], 4),
  });
}

test("distant polygons skip vertex tests and touching edges still hit", () => {
  const a = square(20, 10);
  const b = square(100, 10);
  let checks = 0;
  a.polygon.contains = b.polygon.contains = function (x, y) {
    checks++;
    return this.bounds.contains(x, y);
  };
  assert.equal(a.isCollision(b), false);
  assert.equal(checks, 0);
  b.x = 30;
  assert.equal(a.isCollision(b), true);
  assert.ok(checks > 0);
});

test("translated diamond hits match an independent distance check", () => {
  const a = square(40, 50);
  const b = square(40, 50);
  // Two radius-five diamonds touch at Manhattan distance ten. This
  // checks both directions, including offsets inside the bounding box.
  for (const sprite of [a, b]) {
    sprite.polygon = new Polygon([-5, 0, 5, 0], [0, -5, 0, 5], 4);
  }
  for (let dx = -12; dx <= 12; dx++) {
    for (let dy = -12; dy <= 12; dy++) {
      b.setLocation(a.x + dx, a.y + dy);
      b.getShapeRect();
      const expected = Math.abs(dx) + Math.abs(dy) <= 10;
      assert.equal(a.isCollision(b), expected);
      assert.equal(b.isCollision(a), expected);
    }
  }
});

test("translated polygon accepts enclosed rectangles without moving its bounds", () => {
  const ship = square(80, 90);
  const shot = { shapeType: 0, shapeRect: new Rectangle(79, 89, 2, 2) };
  assert.equal(ship.isCollision(shot), true);
  assert.equal(ship.polygon.bounds.x, -5);
  shot.shapeRect.setLocation(300, 400);
  ship.polygon.contains = ship.polygon.crossesEdge = () =>
    assert.fail("distant rectangles need no vertices");
  assert.equal(ship.isCollision(shot), false);
});

test("radial collisions ignore ordinary boxes and preserve target order", () => {
  const hits = [];
  const nuke = Object.assign(Object.create(NukeSprite.prototype), {
    x: 0, y: 0, radius: 200, shapeRect: new Rectangle(),
    setCollided() { this.hasCollided = true; },
  });
  const targets = [20, 180, 190].map(x => ({
    x, y: 0, shapeRect: new Rectangle(x, 0, 1, 1),
    setCollided() { hits.push(x); },
  }));
  Game.prototype.doCollisions.call({ badGuys: [nuke], goodGuys: targets });
  assert.deepEqual(hits, [180]);
});

test("wormhole rings repeat after 20 phases while labels and position stay live", () => {
  let ellipses = 0;
  const ctx = { beginPath() {}, ellipse() { ellipses++; }, stroke() {} };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const game = {
      colors: { colors: Array.from({ length: 11 }, () => Array(20).fill("red")) },
      world: { width: 800, height: 600 }, orbitDistance: 100, drawEnemyTeamShape() {},
    };
    const portal = new PortalSprite(0, game, { username: "A", slot: 1, color: "red" });
    const frames = [];
    const labels = [];
    const screen = {
      beginPath() {}, drawImage(...args) { frames.push(args); },
      fillText(text) { labels.push(text); },
    };
    for (let i = 0; i <= 20; i++) {
      portal.spriteCycle = i;
      portal.x++;
      portal.drawSelf(screen);
    }
    assert.equal(ellipses, 20 * 30);
    assert.equal(frames[0][0], frames[20][0]);
    assert.notEqual(frames[0][0], frames[1][0]);
    assert.equal(frames[20][1] - frames[0][1], 20);
    assert.equal(labels.length, 21);
  } finally {
    delete globalThis.document;
  }
});

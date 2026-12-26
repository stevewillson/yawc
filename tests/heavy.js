import { Game } from "../Game.js";
import { SpriteColors } from "../SpriteColors.js";
import { Sprite } from "../sprites/Sprite.js";
import { PortalSprite } from "../sprites/PortalSprite.js";
import { MineLayerSprite } from "../sprites/MineLayerSprite.js";
import { PortalBeamSprite } from "../sprites/PortalBeamSprite.js";
import { ScarabSprite } from "../sprites/ScarabSprite.js";
import { PowerupSprite } from "../sprites/PowerupSprite.js";
import { Polygon } from "../Polygon.js";

// Batch calls to reduce timer noise. Keep timing thresholds out of CI.
function measure(work, batch) {
  const samples = [];
  for (let i = 0; i < 35; i++) {
    const start = performance.now();
    for (let j = 0; j < batch; j++) work();
    if (i >= 5) samples.push((performance.now() - start) / batch);
  }
  samples.sort((a, b) => a - b);
  return { medianMs: +samples[15].toFixed(3), p95Ms: +samples[28].toFixed(3) };
}

export function run() {
  const game = Object.assign(Object.create(Game.prototype), {
    colors: new SpriteColors(), world: { width: 1600, height: 1200 },
    orbitDistance: 200, drawEnemyTeamShape() {},
  });
  const result = {};
  for (const [enemies, shots, spread, ships] of [[120, 80, 1200], [400, 200, 1200], [400, 200, 300], [400, 8, 1200, true]]) {
    let seed = 41;
    const coordinate = () => (seed = seed * 16807 % 2147483647) % spread;
    function populate(count, enemy) {
      const sprites = new Map();
      for (let i = 0; i < count; i++) {
        const s = new Sprite(coordinate(), coordinate(), game);
        const size = enemy || ships ? 32 : 8;
        s.shapeRect.setBounds(s.x - size / 2, s.y - size / 2, size, size);
        if (ships || (enemy && i % 2 === 0)) {
          s.shapeType = 1;
          s.polygon = new Polygon([-16, 0, 16, 0], [0, -16, 0, 16], 4);
        }
        sprites.set(s.spriteId, s);
      }
      return sprites;
    }
    game.badGuys = populate(enemies, true);
    game.goodGuys = populate(shots, false);
    // Replay the same encounters, including early exits after impact.
    const all = [...game.badGuys.values(), ...game.goodGuys.values()];
    const timing = measure(() => {
      for (const sprite of all) sprite.hasCollided = false;
      game.doCollisions();
    }, 10);
    result[`${enemies}x${shots} spread ${spread}`] = {
      ...timing, hits: all.filter(s => s.hasCollided).length / 2,
    };
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  ctx.translate(-200, -300);
  const portals = Array.from({ length: 8 }, (_, slot) =>
    new PortalSprite(slot * 45, game, { slot, username: "Player", color: "white" }));
  for (const portal of portals) portal.warpingIn = false;
  result.eightPortals = measure(() => {
    ctx.clearRect(200, 300, canvas.width, canvas.height);
    for (const portal of portals) {
      portal.spriteCycle++;
      portal.setOrbit();
      portal.drawSelf(ctx);
    }
    // Force the browser to rasterize queued drawing commands.
    ctx.getImageData(0, 0, 1, 1);
  }, 5);
  // Isolate movement from spawning mines so every sample does the same work.
  const layers = Array.from({ length: 100 }, (_, i) => {
    const layer = new MineLayerSprite(100 + i, 300, game);
    layer.directionalCycles = 100;
    layer.vx = 1;
    return layer;
  });
  result.mineLayerMovement = measure(() => {
    for (const layer of layers) {
      layer.spriteCycle = 0;
      layer.behave();
    }
  }, 100);

  game.user = { userSprite: { x: 500, y: 500 } };
  game.gameNetLogic = { clientUserManager: {} };
  game.badGuys.clear();
  game.allSprites = new Map();
  const targets = Array.from({ length: 200 }, (_, i) => {
    const pickup = new PowerupSprite(80 * (i % 20), 110 * Math.floor(i / 20), game, 14);
    pickup.addSelf();
    return pickup;
  });
  const scarabs = Array.from({ length: 20 }, (_, i) =>
    new ScarabSprite(70 * i, 500, game, portals[i % 8]));
  result.scarabSearch = measure(() => {
    for (const scarab of scarabs) scarab.trackingSprite = scarab.findClosestPowerup();
  }, 10);

  const beams = portals.map((portal, i) => {
    const beam = new PortalBeamSprite(portal, game);
    beam.attackAngle = i * Math.PI / 4 - Math.PI;
    beam.beamDirection = 0;
    beam.spriteCycle = PortalBeamSprite.CHARGE_TICKS;
    beam.behave();
    return beam;
  });
  let hits = 0;
  const beamTiming = measure(() => {
    hits = 0;
    for (const beam of beams) {
      for (const target of targets) if (beam.isCollision(target)) hits++;
    }
  }, 10);
  result.beamIntersections = { ...beamTiming, hits };
  return result;
}

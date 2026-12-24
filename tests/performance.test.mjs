import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../Game.js";
import { WHUtil } from "../WHUtil.js";

// Drive the real frame scheduler with synthetic timestamps so test results
// are independent of the display and the speed of the test machine.
function fixture(mode = "playing") {
  return Object.assign(Object.create(Game.prototype), {
    mode, lastTime: 0, pendingTicks: 0, cycle: 0, draws: 0,
    waitTicks: 0, userShipType: 1, currentFighterShade: 0, zoomInIntro: 0,
    incomingCycle: 0, incomingIconCycle: 0, incomingIconIndex: 0,
    user: { userSprite: { getViewportRect: () => ({}) } },
    allSprites: new Map(),
    update() { this.cycle++; },
    render() { this.draws++; },
  });
}

for (const hz of [30, 60, 90, 120, 144]) {
  test(`ten seconds at ${hz} Hz preserves game speed and limits lobby draws`, () => {
    const game = fixture();
    const lobby = fixture("waiting");
    for (let frame = 1; frame <= hz * 10; frame++) {
      const timestamp = frame * 1000 / hz;
      game.advanceFrame(timestamp);
      lobby.advanceFrame(timestamp);
    }
    assert.equal(game.cycle, 600);
    assert.equal(game.getTimeElapsed(), 10000);
    assert.equal(game.draws, Math.min(hz, 60) * 10);
    assert.equal(lobby.draws, 200);
    assert.equal(lobby.cycle, 0);
  });
}

test("a long pause allows only six updates and leaves no backlog", () => {
  const game = fixture();
  game.incomingIconCycle = 10;
  game.advanceFrame(60000);
  game.advanceFrame(60000);
  game.advanceFrame(60008);
  assert.equal(game.cycle, 6);
  assert.equal(game.draws, 1);
  assert.equal(game.incomingIconCycle, 4);
  game.advanceFrame(60017);
  assert.equal(game.cycle, 7);
});

test("each sprite sheet needs only one DOM lookup", () => {
  const reads = [];
  globalThis.document = { getElementById(id) { reads.push(id); return { id }; } };
  try {
    assert.equal(WHUtil.smallPowerups, WHUtil.smallPowerups);
    assert.equal(WHUtil.powerups, WHUtil.powerups);
    assert.deepEqual(reads, ["smallPowerupImages", "powerupImages"]);
  } finally {
    delete globalThis.document;
    delete WHUtil.smallSheet;
    delete WHUtil.fullSheet;
  }
});

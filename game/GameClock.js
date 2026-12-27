// Physics and cooldowns use 60 Hz ticks. Limit a single callback to 100 ms
// of simulation so returning from a background tab cannot stall the browser.
export const TICKS_PER_SECOND = 60;
export const WAIT_TICKS_PER_DRAW = 3; // 20 Hz ship preview
const MAX_STEPS = 6;

/** @param {{lastTime: number, pendingTicks: number}} game */
export function resetClock(game) {
  game.lastTime = performance.now();
  game.pendingTicks = 0;
}

/** Consume elapsed milliseconds and carry fractional ticks into the next frame.
 * @param {{lastTime: number, pendingTicks: number}} game
 * @param {number} timeStamp Animation frame timestamp in milliseconds.
 * @returns {number} Whole simulation ticks due, capped at MAX_STEPS.
 */
export function takeSteps(game, timeStamp) {
  // A callback timestamp can predate an input event that reset the clock.
  if (timeStamp <= game.lastTime) return 0;
  const elapsed = timeStamp - game.lastTime;
  game.lastTime = timeStamp;
  game.pendingTicks += Math.min(MAX_STEPS, elapsed * TICKS_PER_SECOND / 1000);

  // Keep fractional ticks across callbacks. The tolerance absorbs rounding
  // at exact frame boundaries (for example 1000 / 60 milliseconds).
  const steps = Math.floor(game.pendingTicks + 1e-9);
  if (!steps) return 0;
  game.pendingTicks -= steps;
  return steps;
}

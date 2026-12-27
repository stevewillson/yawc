import { SHIP_COUNT } from "../ShipType.js";
import { SHIP_CELL, VIEW } from "./GameLayout.js";
import { WAIT_TICKS_PER_DRAW } from "./GameClock.js";

const CONTROLS = new Map([
  ["ArrowRight", "right"],
  ["ArrowLeft", "left"],
  ["ArrowUp", "up"],
  ["Space", "spacebar"],
  ["KeyF", "fKey"],
  ["KeyD", "special"],
]);

/** Bind once per game so teardown removes the exact same callbacks. */
export class InputController {
  constructor(game) {
    this.click = game.processClick.bind(game);
    this.keyDown = game.onkeydown.bind(game);
    this.keyUp = game.onkeyup.bind(game);
    this.clearInput = game.releaseControls.bind(game);
  }

  attach(canvas) {
    canvas.addEventListener("mousedown", this.click);
    document.addEventListener("keydown", this.keyDown);
    document.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.clearInput);
    document.addEventListener("visibilitychange", this.clearInput);
  }

  detach(canvas) {
    canvas?.removeEventListener("mousedown", this.click);
    document.removeEventListener("keydown", this.keyDown);
    document.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.clearInput);
    document.removeEventListener("visibilitychange", this.clearInput);
  }
}

export function releaseControls(game) {
  for (const key of Object.keys(game.input)) game.input[key] = false;
  game.specialPressed = false;
  const ship = game.user?.userSprite;
  if (ship) {
    ship.queuedShots = 0;
    ship.firePrimaryWeapon = false;
    ship.specialHeld = false;
    ship.specialPressed = false;
    ship.thrustOn = false;
  }
}

const ALTERNATE = new Map([
  ["KeyA", "left"], ["KeyW", "up"], ["KeyD", "right"],
  ["Space", "spacebar"], ["KeyF", "fKey"], ["KeyE", "special"],
]);

function action(game, code) {
  return (game.gameNetLogic?.effects?.alternate ? ALTERNATE : CONTROLS).get(code);
}

export function onkeyup(game, e) {
  const key = action(game, e.code);
  if (key) game.input[key] = false;
}

export function onkeydown(game, e) {
  if (
    e.altKey || e.ctrlKey || e.metaKey || e.isComposing ||
    e.target.closest?.("input, select, textarea, [contenteditable=true]")
  ) return;
  if (e.code === "F3") {
    e.preventDefault();
    if (e.repeat) return;
    game.showStats = !game.showStats;
    game.statsStart = game.fps = undefined;
    game.statsFrames = 0;
    return;
  }
  const key = action(game, e.code);
  if (!key || game.mode !== "playing" || game.user.gameOver) return;
  e.preventDefault();
  if (e.repeat || game.input[key]) return;
  game.input[key] = true;
  // Keep quick taps until the next tick, even if keyup precedes that tick.
  if (key === "fKey") {
    // Queue distinct presses during cooldown, never spending future pickups.
    const ship = game.user.userSprite;
    ship.queuedShots = Math.min(game.user.numPowerups, ship.queuedShots + 1);
  }
  if (key === "special") game.specialPressed = true;
}

export function processClick(game, event) {
  if (game.mode !== "waiting") return;
  // Convert page pixels back into logical coordinates after a CSS resize.
  const box = game.canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const x = (event.clientX - box.left) * VIEW.width / box.width -
    game.intro_shipX;
  const y = (event.clientY - box.top) * VIEW.height / box.height -
    game.intro_shipY;
  if (x < 0 || x >= SHIP_COUNT * SHIP_CELL || y < 0 || y >= SHIP_CELL) return;
  game.userShipType = Math.floor(x / SHIP_CELL);
  game.zoomInIntro = 0;
  game.waitTicks = WAIT_TICKS_PER_DRAW;
  game.user.shipType = game.userShipType;
  game.user.userSprite.removeSelf();
  game.spawnShip();
  game.sendState();
}

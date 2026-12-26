import { isShipType, SHIP_COUNT } from "./ShipType.js";
import { ClientRoomManager } from "./ClientRoomManager.js";
import { ClientUser } from "./ClientUser.js";
import { Rectangle } from "./Rectangle.js";
import { SpriteColors } from "./SpriteColors.js";
import { WHUtil } from "./WHUtil.js";
import { PortalSprite } from "./sprites/PortalSprite.js";
import { PowerupSprite } from "./sprites/PowerupSprite.js";
import { UserSprite } from "./sprites/UserSprite.js";
import { WallCrawlerSprite } from "./sprites/WallCrawlerSprite.js";

// Physics and cooldowns use 60 Hz ticks. Limit a single callback to 100 ms
// of simulation so returning from a background tab cannot stall the browser.
const TICKS_PER_SECOND = 60;
const MAX_STEPS = 6;
const WAIT_TICKS_PER_DRAW = 3;

// All clients simulate the same area. CSS scales the viewport independently.
const VIEW = { width: 960, height: 640 };
const ARENAS = [
  null,
  { width: 1280, height: 960, orbit: 150 },
  { width: 1600, height: 1120, orbit: 240 },
  { width: 1920, height: 1280, orbit: 280 },
];
const SHIP_CELL = 50;
const CONTROLS = new Map([
  ["ArrowRight", "right"], ["ArrowLeft", "left"], ["ArrowUp", "up"],
  ["Space", "spacebar"], ["KeyF", "fKey"], ["KeyD", "special"],
]);

export class Game {
  constructor(gameNetLogic) {
    this.showStats = false;
    this.gameNetLogic = gameNetLogic;

    this.input = {
      right: false,
      left: false,
      up: false,
      spacebar: false,
      fKey: false,
      special: false,
    };

    this.colors = new SpriteColors();

    this.novaInfo = [];
    this.orbitDistance = 240;

    this.borderShades = new Array(6);

    // sprite arrays
    this.allSprites = new Map();
    this.badGuys = new Map();
    this.goodGuys = new Map();

    // track the total number of bullets here
    this.nBullets = 0;

    this.mode = "waiting";

    this.powerups = new Array(5);
    this.numPowerups = 0;

    // shortcuts for the game's room and user
    this.room = this.gameNetLogic.clientRoomManager.getRoomById(
      this.gameNetLogic.roomId,
    );
    this.user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );

    this.currentFighterShade = 0;

    // default to using the shipType of 1
    this.userShipType = 1;
    this.zoomInIntro = 0;

    this.incomingCycle = 0;

    // array to store the user messages in
    this.userMessages = [];

    this.canvas = undefined;
    this.context = undefined;

    this.cycle = undefined;

    this.requestSidebar(true);
    this.refreshUserBar = true;

    // load audio files
    this.fireSound = new Audio("./sound/fire.mp3");
    this.explosionSound = new Audio("./sound/explosion.mp3");
    this.powerupSound = new Audio("./sound/magic.mp3");
    this.thrustSound = new Audio("./sound/thrust.mp3");

    this.tick = this.gameLoop.bind(this);
    this.click = this.processClick.bind(this);
    this.keyDown = this.onkeydown.bind(this);
    this.keyUp = this.onkeyup.bind(this);
    this.clearInput = this.releaseControls.bind(this);
    this.frame = null;
  }

  start() {
    if (this.frame !== null) return;
    this.reset();
    this.canvas.addEventListener("mousedown", this.click);
    document.addEventListener("keydown", this.keyDown);
    document.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.clearInput);
    document.addEventListener("visibilitychange", this.clearInput);
    this.frame = window.requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.canvas?.removeEventListener("mousedown", this.click);
    document.removeEventListener("keydown", this.keyDown);
    document.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.clearInput);
    document.removeEventListener("visibilitychange", this.clearInput);
    this.releaseControls();
    this.user.userSprite = null;
    for (const id of this.room.userIds) {
      const player = this.gameNetLogic.clientUserManager.users.get(id);
      if (player) player.portalSprite = null;
    }
  }

  releaseControls() {
    for (const key of Object.keys(this.input)) this.input[key] = false;
    this.specialPressed = false;
    const ship = this.user?.userSprite;
    if (ship) {
      ship.queuedShots = 0;
      ship.firePrimaryWeapon = false;
      ship.specialHeld = false;
      ship.specialPressed = false;
      ship.thrustOn = false;
    }
  }

  onkeyup(e) {
    const key = CONTROLS.get(e.code);
    if (key) this.input[key] = false;
  }

  onkeydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing ||
        e.target.closest?.("input, select, textarea, [contenteditable=true]")) return;
    if (e.code === "F3") {
      e.preventDefault();
      if (e.repeat) return;
      this.showStats = !this.showStats;
      this.statsStart = this.fps = undefined;
      this.statsFrames = 0;
      return;
    }
    const key = CONTROLS.get(e.code);
    if (!key || this.mode !== "playing" || this.user.gameOver) return;
    e.preventDefault();
    if (e.repeat || this.input[key]) return;
    this.input[key] = true;
    // Keep quick taps until the next tick, even if keyup precedes that tick.
    if (key === "fKey") {
      // Queue distinct presses during cooldown, never spending future pickups.
      const ship = this.user.userSprite;
      ship.queuedShots = Math.min(this.user.numPowerups, ship.queuedShots + 1);
    }
    if (key === "special") this.specialPressed = true;
  }

  prepareCanvas() {
    this.canvas = document.getElementById("GameCanvas");
    this.userStatusCanvas = document.getElementById("UserStatusCanvas");
    this.otherStatusCanvas = document.getElementById("OtherStatusCanvas");

    this.userStatusCanvas.width = 430;
    this.userStatusCanvas.height = 49;

    this.otherStatusCanvas.width = 144;
    this.otherStatusCanvas.height = 474;

    // set the other status bar so that it is aligned with the game screen
    this.otherStatusCanvas.style.marginTop = this.userStatusCanvas.height + "px";

    this.userStatusContext = this.userStatusCanvas.getContext("2d");
    this.otherStatusContext = this.otherStatusCanvas.getContext("2d");

    this.context = this.canvas.getContext("2d");

    this.context.globalCompositeOperation = "source-over";

    document.body.style.margin = 0;
    document.body.style.padding = 0;

    // Keep game coordinates stable across browser sizes.
    this.canvas.width = VIEW.width;
    this.canvas.height = VIEW.height;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  update() {
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );

    if (this.input.right) {
      user.userSprite.dRotate = Math.abs(user.userSprite.dRotate);
      user.userSprite.isRotating = true;
    }
    if (this.input.left) {
      user.userSprite.dRotate = -1 * Math.abs(user.userSprite.dRotate);
      user.userSprite.isRotating = true;
    }
    const ship = user.userSprite;
    ship.thrustOn = this.input.up;
    ship.firePrimaryWeapon = this.input.spacebar;
    ship.specialPressed = this.specialPressed;
    ship.specialHeld = this.input.special;
    this.specialPressed = false;

    // methods from doPlayCycle
    this.cycle++;
    // Pickups, abilities and hits can all change the same snapshot in one tick.
    this.batchingState = true;
    try {
      this.doBehavior();
      this.doCollisions();
    } finally {
      this.batchingState = false;
    }
    if (this.statePending) {
      this.statePending = false;
      // A lethal hit already sent the destruction packet.
      if (!ship.shouldRemoveSelf) this.sendState();
    }
    this.checkSidebar();
  }

  render() {
    // the full canvas is drawn and then only a portion of it is displayed to the
    // viewport canvas

    // draw the game on the canvas
    this.draw(this.context);

    if (this.mode == "waiting") {
      // ship selection area
      this.drawIntro(this.context);

      const room = this.gameNetLogic.clientRoomManager.getRoomById(
        this.gameNetLogic.roomId,
      );

      if (room != null) {
        // if the game is already playing, wait for the next game
        if (room.status == "playing") {
          this.drawStrings(this.context, "Waiting for", "Next Game");
        } else if (room.status == "countdown") {
          this.drawStrings(this.context, "Countdown", "" + room.countdown);
          // write a message depending on how many users there are
        } else if (room.numUsers() < 2) {
          this.drawStrings(this.context, "Waiting for", "More Users");
        } else {
          this.drawStrings(this.context, "Press Play Button", "To Start");
        }
      }
    }

    // refresh the user bar after getting a powerup
    if (this.refreshUserBar) {
      this.drawUserBar(this.userStatusContext);
    }
    if (this.refreshOtherBar) {
      this.drawOtherBar(this.otherStatusContext, this.refreshAll);
      this.refreshAll = false;
    }
  }

  /**
   * Reset the game
   */
  reset() {
    this.releaseControls();
    this.init();
    this.color = this.colors.colors[this.user.slot][0];
    this.gameOver = false;
    this.gameOverCycle = 0;

    this.mode = "waiting";
    // refresh the user and other bar
    this.refreshUserBar = true;
    this.requestSidebar(true);
  }

  init() {
    this.prepareCanvas();

    this.board = this.viewport = VIEW;
    const arena = ARENAS[this.room.boardSize] ?? ARENAS[3];
    this.world = { width: arena.width, height: arena.height };
    this.orbitDistance = arena.orbit;
    this.viewportRect = new Rectangle(0, 0, VIEW.width, VIEW.height);
    this.globalBoundingRect = new Rectangle(0, 0, arena.width, arena.height);

    // set position for the welcome screen elements
    this.intro = { width: 410, height: 260 };
    this.introX = (this.board.width - this.intro.width) / 2;
    this.introY = this.board.height - this.intro.height - 10;
    this.intro_shipX = this.introX + 5;
    this.intro_shipY = this.introY + 40;

    this.incomingCycle = 0;
    this.incomingIconCycle = 0;
    this.incomingWhoStack = [];
    this.incomingSlot = null;
    this.currentShade = 0;
    this.incomingTypeStack = [];
    this.incomingIconIndex = 0;
    this.incomingNukeCycle = 0;

    this.numPowerups = 0;
    this.flashScreenColor = "black";

    // Clear elimination flags before accepting ship choices for the rematch.
    for (const id of this.room.userIds) {
      if (id != null) this.gameNetLogic.clientUserManager.users.get(id).reset();
    }

    this.gameOver = false;
    this.refreshUserBar = true;

    // clear sprite arrays
    this.allSprites.clear();
    this.badGuys.clear();
    this.goodGuys.clear();

    this.resetClock();
    this.waitTicks = 0;
    this.cycle = 0;

    // generate the stars
    this.initStars(70);

    this.nBullets = 0;

    // set user messages to an empty array
    this.userMessages = [];

    this.winningUserString = null;

    const user = this.user;
    this.spawnShip();

    this.initBorderShade(user);

    new WallCrawlerSprite(0, 0, this, true).addSelf();
    new WallCrawlerSprite(0, 0, this, false).addSelf();
  }

  resetClock() {
    this.lastTime = performance.now();
    this.pendingTicks = 0;
  }

  gameLoop(timeStamp) {
    if (this.frame === null || this.gameNetLogic.roomId !== this.room.roomId) return;
    this.advanceFrame(timeStamp);
    this.frame = window.requestAnimationFrame(this.tick);
  }

  advanceFrame(timeStamp) {
    // A callback timestamp can predate an input event that reset the clock.
    if (timeStamp <= this.lastTime) return;
    const elapsed = timeStamp - this.lastTime;
    this.lastTime = timeStamp;
    this.pendingTicks += Math.min(MAX_STEPS, elapsed * TICKS_PER_SECOND / 1000);

    // Keep fractional ticks across callbacks. The tolerance absorbs rounding
    // at exact frame boundaries (for example 1000 / 60 milliseconds).
    const steps = Math.floor(this.pendingTicks + 1e-9);
    if (!steps) return;
    this.pendingTicks -= steps;

    if (this.mode === "waiting") {
      // Preview animation uses simulation time, even at 20 draws per second.
      this.waitTicks += steps;
      this.currentFighterShade = (this.currentFighterShade + steps) % 40;
      const zoom = UserSprite.fighterData[this.userShipType].zoomScale;
      this.zoomInIntro = Math.min(zoom, this.zoomInIntro + steps * zoom / 50);
      if (this.waitTicks < WAIT_TICKS_PER_DRAW) return;
      this.waitTicks %= WAIT_TICKS_PER_DRAW;
      this.requestSidebar();
    } else if (this.mode === "gameOver") {
      this.gameOverCycle += steps;
      if (this.gameOverCycle >= 2 * TICKS_PER_SECOND) this.reset();
    } else if (this.mode === "playing") {
      // Slow displays may need several updates, but only the final state
      // needs to be painted. Visibility affects enemy firing on the next tick.
      for (let i = 0; i < steps; i++) {
        this.advanceIndicators();
        this.update();
        const viewport = this.user.userSprite.getViewportRect();
        for (const sprite of this.allSprites.values()) {
          sprite.inView = sprite.inViewingRect(viewport);
        }
      }
    }
    this.render();
    if (this.showStats) {
      this.statsStart ??= timeStamp;
      this.statsFrames = (this.statsFrames ?? 0) + 1;
      const elapsed = timeStamp - this.statsStart;
      if (elapsed >= 1000) {
        this.fps = Math.round(this.statsFrames * 1000 / elapsed);
        this.statsFrames = 0;
        this.statsStart = timeStamp;
      }
      const ctx = this.context;
      ctx.save();
      ctx.fillStyle = "white";
      ctx.font = "14px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${this.fps ?? "…"} FPS · ${this.allSprites.size} sprites`, VIEW.width - 12, 36);
      ctx.restore();
    }
  }

  advanceIndicators() {
    if (this.incomingCycle > 0) {
      this.incomingCycle--;
      this.currentShade++;
      if (this.incomingNukeCycle > 0) this.incomingNukeCycle--;
    }
    if (this.incomingIconCycle > 0) {
      this.incomingIconCycle--;
    } else if (this.incomingIconIndex > 0) {
      this.incomingIconIndex--;
      this.incomingIconCycle = 50;
      for (let k = 0; k < this.incomingIconIndex; k++) {
        this.incomingTypeStack[k] = this.incomingTypeStack[k + 1];
        this.incomingWhoStack[k] = this.incomingWhoStack[k + 1];
      }
    }
  }

  doBehavior() {
    // loop through all the sprites and remove or do the behavior
    for (const sprite of this.allSprites.values()) {
      if (sprite.shouldRemoveSelf) {
        sprite.removeSelf();
      } else {
        sprite.behave();
      }
    }

    // checks the user message queue and removes messages are past due
    if (
      this.lastCycleForMessages < this.cycle &&
      this.userMessages.length > 0
    ) {
      this.userMessages.shift();
    }

    // Spawn odds increase twice after the initial grace period.
    const seconds = this.cycle / TICKS_PER_SECOND;
    if (seconds < 40) return;
    const odds = seconds > 240 ? 400 : seconds > 120 ? 450 : 500;
    if (WHUtil.randInt(odds) === 1) {
      const portal = this.randomOpponentPortal();
      if (portal) portal.shouldGenEnemy = true;
    }
  }

  randomOpponentPortal() {
    // Reservoir sampling gives each live opponent an equal chance without
    // building a temporary list. Teammates have no hostile portal.
    let chosen = null;
    let count = 0;
    for (const id of this.room.userIds) {
      if (id == null || id === this.gameNetLogic.userId) continue;
      const player = this.gameNetLogic.clientUserManager.users.get(id);
      if (!player?.isPlaying() || (this.room.isTeamRoom && player.teamId === this.teamId)) continue;
      if (WHUtil.randInt(++count) === 0) chosen = player.portalSprite;
    }
    return chosen;
  }

  // check for collisions between good/bad sprites
  doCollisions() {
    for (const enemy of this.badGuys.values()) {
      if (enemy.shouldRemoveSelf || enemy.hasCollided) continue;
      for (const friendly of this.goodGuys.values()) {
        // Keep Map order and let special attacks such as nukes use their
        // own collision rules. Piercing hits can leave the enemy active.
        if (friendly.shouldRemoveSelf || friendly.hasCollided || !enemy.isCollision(friendly)) continue;
        friendly.setCollided(enemy);
        enemy.setCollided(friendly);
        if (enemy.hasCollided) break;
      }
    }
  }

  requestSidebar(full = false) {
    // A later row update must never downgrade a pending layout change.
    this.refreshOtherBar = true;
    this.refreshAll ||= full;
  }

  checkSidebar() {
    for (const id of this.room.userIds) {
      if (id == null) continue;
      const user = this.gameNetLogic.clientUserManager.users.get(id);
      if (user.offsetCycle > 0) {
        user.offsetCycle--;
        user.refresh = true;
        this.requestSidebar();
      }
    }
  }

  setTeam(s, b) {
    if (this.gameNetLogic.username == s) {
      this.teamId = b;
    } else {
      const room = this.gameNetLogic.clientRoomManager.getRoomById(
        this.gameNetLogic.roomId,
      );
      for (let i = 0; i < room.userIds.length; ++i) {
        if (room.userIds[i] != null) {
          const user = this.gameNetLogic.clientUserManager.users.get(
            room.userIds[i],
          );
          if (user.username == s) {
            user.teamId = b;
          }
          user.refresh = true;
        }
      }
    }
    this.requestSidebar();
  }

  // remove all the zappable sprites on the screen
  clearScreen() {
    this.flashScreenColor = "white";
    this.badGuys.forEach((sprite) => {
      if (sprite.inView && (!sprite.indestructible || sprite.zappable)) {
        sprite.killSelf();
      }
    });
  }

  // draw the Game to the canvas
  draw(context) {
    // get the user object
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );
    if (user.userSprite != null) {
      // get the viewable area for the user
      let viewportRect = user.userSprite.getViewportRect();

      context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      context.fillStyle = "black";
      context.fillRect(0, 0, this.canvas.width, this.canvas.height);

      this.drawStars(context, "gray", this.narrowStar);
      // draw pointers to other wormholes
      this.drawPointers(context, viewportRect);
      context.translate(-viewportRect.x, -viewportRect.y);
      this.drawBorder(context);
      this.drawStars(context, "white", this.star);
      this.drawRing(context);

      const room = this.gameNetLogic.clientRoomManager.getRoomById(
        this.gameNetLogic.roomId,
      );
      if (user.teamId != 0 && room.isTeamRoom && !this.gameOver) {
        this.drawTeamStuff(context);
      }

      for (const sprite of this.allSprites.values()) {
        const visible = this.mode === "playing" ? sprite.inView : sprite.inViewingRect(viewportRect);
        if (visible && !sprite.shouldRemoveSelf) sprite.drawSelf(context);
      }

      context.translate(viewportRect.x, viewportRect.y);

      if (this.incomingCycle > 0) {
        context.font = "40px helvetica";

        context.textAlign = "center";
        context.strokeStyle =
          this.colors.colors[this.incomingSlot]?.[this.currentShade % 20] ?? "white";
        context.strokeText("I N C O M I N G", this.board.width / 2, 200);
        if (this.incomingNukeCycle > 0) {
          context.strokeText("N U K E", this.board.width / 2, 240);
        }
      }

      // draw the incoming icons
      const img = WHUtil.smallPowerups;
      const imgWidth = 21;
      const imgHeight = 17;
      for (let i = 0; i < this.incomingIconIndex; i++) {
        let shiftedNumber = this.incomingTypeStack[i] - 6;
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
          2,
          i * 15 + 31,
          imgWidth,
          imgHeight - 2,
        );
      }

      // draw the winning user string
      if (this.winningUserString != null) {
        context.beginPath();
        context.font = "40px helvetica";
        context.textAlign = "center";
        context.fillStyle = "white";
        // put the text on the center of the board
        context.fillText("GAME OVER!", this.board.width / 2, 100);
        context.fillText(this.winningUserString, this.board.width / 2, 150);
      }

      // draw the userMessages
      context.fillStyle = "white";
      context.font = "12px helvetica";
      context.textAlign = "left";
      for (let n = 0; n < this.userMessages.length; n++) {
        context.fillText(this.userMessages[n], 10, 20 * (n + 1));
      }
    }
    if (user.teamId != 0) {
      context.font = "12px helvetica";
      context.fillStyle = ClientRoomManager.TEAM_COLORS[user.teamId];
      context.fillText(
        `${ClientRoomManager.TEAM_NAMES[user.teamId]} member`,
        this.board.width - 135,
        13,
      );
    }
    context.strokeStyle = "white";
    context.strokeRect(0, 0, this.board.width - 1, this.board.height - 1);
  }

  /**
   * Initialize the border shade
   *
   * @param {Object<ClientUser>} user
   */
  initBorderShade(user) {
    // initialize the border shade color
    if (user.color != null) {
      // reimplement the Java .darker() function
      const DARKER_FACTOR = 0.251;
      this.borderShades[0] = user.color;
      for (let i = 0; i < this.borderShades.length - 1; i++) {
        // get the rgb values of the color
        let curColorRGB = WHUtil.nameToRGB(this.borderShades[i]);
        // get the 3 RGB values
        let rgb = curColorRGB.replace(/[^\d,]/g, "").split(",");
        let tempColor = `rgb(${rgb[0] * DARKER_FACTOR}, ${
          rgb[1] * DARKER_FACTOR
        }, ${rgb[2] * DARKER_FACTOR})`;
        this.borderShades[i + 1] = tempColor;
      }
    }
  }

  // draw a line to point to other wormholes
  drawPointers(context, viewportRect) {
    const room = this.gameNetLogic.clientRoomManager.getRoomById(
      this.gameNetLogic.roomId,
    );
    for (let i = 0; i < room.userIds.length; i++) {
      if (room.userIds[i] != null) {
        const user = this.gameNetLogic.clientUserManager.users.get(
          room.userIds[i],
        );

        if (user.isPlaying()) {
          let n = user.portalSprite.x - this.user.userSprite.x;
          let n2 = user.portalSprite.y - this.user.userSprite.y;
          // Show the arrow as soon as the portal center leaves either axis.
          if (!viewportRect.contains(user.portalSprite.x, user.portalSprite.y)) {
            const hyp = Math.hypot(n, n2);
            let n3 = (180 * n) / hyp;
            let n4 = (180 * n2) / hyp;
            let n5 = n3 + this.viewport.width / 2;
            let n6 = n4 + this.viewport.height / 2;

            let atan = Math.atan(n2 / n);
            let n7 = 171;
            if (n < 0) {
              n7 = -n7;
            }
            let n8 = atan + 0.04;
            let n9 = atan - 0.04;
            let n10 = n7 * Math.cos(n8) + this.viewport.width / 2;
            let n11 = n7 * Math.sin(n8) + this.viewport.height / 2;
            let n12 = n7 * Math.cos(n9) + this.viewport.width / 2;
            let n13 = n7 * Math.sin(n9) + this.viewport.height / 2;

            context.strokeStyle = user.color;
            context.lineWidth = 1;
            context.beginPath();
            context.moveTo(n5, n6);
            context.lineTo(
              n3 * 0.9 + this.viewport.width / 2,
              n4 * 0.9 + this.viewport.height / 2,
            );

            context.moveTo(n5, n6);
            context.lineTo(n10, n11);

            context.moveTo(n5, n6);
            context.lineTo(n12, n13);

            context.moveTo(n12, n13);
            context.lineTo(n10, n11);
            context.stroke();
          }
        }
      }
    }
  }

  /**
   * drawRing
   * @param context a canvas context to draw the ring
   * @description draws a gray ring to place the portals on
   */
  drawRing(context) {
    context.strokeStyle = "gray";
    WHUtil.drawCenteredCircle(
      context,
      this.world.width / 2,
      this.world.height / 2,
      this.orbitDistance,
    );
  }

  drawEnemyTeamShape(context, x, y) {
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );
    if (user.teamId != 0) {
      ClientUser.drawTeamShape(context, x, y, 3 - user.teamId);
    }
  }

  /**
   * Draws a border around the world
   * @param context a canvas context to draw the border
   */
  drawBorder(context) {
    // draw the outer border box
    context.lineWidth = 1;
    context.beginPath();
    for (let i = 0; i < this.borderShades.length; i++) {
      context.strokeStyle = this.borderShades[i];
      context.strokeRect(
        -i,
        -i,
        this.world.width + i * 2,
        this.world.height + i * 2,
      );
    }
  }

  drawStars(context, color, starLocations) {
    // set the color of the stars
    context.fillStyle = color;
    context.beginPath();
    for (let i = 0; i < starLocations.length; i++) {
      context.fillRect(
        starLocations[i][0],
        starLocations[i][1],
        this.starSize[i],
        this.starSize[i],
      );
    }
  }

  // generate locations for the stars
  initStars(numStars) {
    // fill out stars for the board
    // randomly space them
    this.star = [];
    this.narrowStar = [];
    this.starSize = [];
    this.numStars = numStars;

    for (let i = 0; i < this.numStars; i++) {
      this.star.push([
        WHUtil.randInt(this.world.width),
        WHUtil.randInt(this.world.height),
      ]);

      this.narrowStar.push([
        WHUtil.randInt(this.world.width),
        WHUtil.randInt(this.world.height),
      ]);

      this.starSize.push(WHUtil.randInt(2) + 1);
    }
  }

  drawStrings(context, string1, string2) {
    let n = this.introY - 115;
    let n2 = n + 30;
    context.fillStyle = this.color;
    context.strokeStyle = this.color;
    context.lineWidth = 1;

    context.beginPath();
    context.roundRect(50, n, this.board.width - 100, 100, 30);
    context.fill();
    context.stroke();

    context.fillStyle = this.color == "blue" ? "white" : "black";
    context.strokeStyle = this.color == "blue" ? "white" : "black";
    this.drawCenteredText(context, "Yet Another Wormhole Clone", n2);
    this.drawCenteredText(context, string1, n2 + 28);
    this.drawCenteredText(context, string2, n2 + 56);
  }

  drawCenteredText(context, text, y) {
    let x = this.board.width / 2;
    context.font = "20px helvetica";
    context.textAlign = "center";
    context.fillText(text, x, y);
  }

  drawCenteredText2(context, text, y, xOffset, elementWidth) {
    context.textAlign = "center";
    context.fillText(text, xOffset + elementWidth / 2, y);
  }

  drawTeamStuff(context) {
    let b = 3 - this.teamId;

    let color = ClientRoomManager.TEAM_COLORS[b];
    const boardCenterX = this.world.width / 2;
    const boardCenterY = this.world.height / 2;
    context.strokeStyle = color;
    context.fillStyle = color;

    // get the room
    const room = this.gameNetLogic.clientRoomManager.getRoomById(
      this.gameNetLogic.roomId,
    );

    for (let i = 0; i < room.userIds.length; ++i) {
      if (room.userIds[i] != null) {
        const user = this.gameNetLogic.clientUserManager.users.get(
          room.userIds[i],
        );
        let portalSprite = user.portalSprite;

        if (
          portalSprite != null &&
          !portalSprite.shouldRemoveSelf &&
          user.teamId != this.teamId
        ) {
          let n = portalSprite.x - boardCenterX;
          let n2 = portalSprite.y - boardCenterY;
          for (let n3 = this.orbitDistance / 35, j = 0; j < n3 - 1; j++) {
            let n4 = boardCenterX + (n / n3) * j;
            let n5 = boardCenterY + (n2 / n3) * j;

            context.lineWidth = 1;
            WHUtil.setColor(context, ClientRoomManager.TEAM_COLORS[b]);
            if (b == 1) {
              context.strokeRect(n4, n5, 8, 8);
            } else {
              context.arc(n4, n5, 9, 0, 2 * Math.PI);
              context.stroke();
            }
          }
        }
      }
    }
  }

  drawTeamShape(context, n, n2) {
    if (this.teamId != 0) {
      ClientUser.drawTeamShape(context, n, n2, this.teamId);
    }
  }

  drawFighter(context, fighterNumber, x, y) {
    context.translate(x, y);

    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );

    // draw all of the fighters
    // do not limit by permissions
    context.fillStyle = this.colors.colors[user.slot][2];
    context.strokeStyle = this.colors.colors[user.slot][2];
    if (this.userShipType == fighterNumber) {
      context.fillStyle =
        this.colors.colors[user.slot][Math.floor(this.currentFighterShade / 2)];
      context.fillRect(-25, -24, 50, 50);
      context.fillStyle = "gray";
      context.fillRect(-20, -20, 40, 40);
      context.fillStyle = user.color;
    } else {
      context.strokeRect(-24, -24, 48, 48);
    }
    context.translate(0, UserSprite.fighterData[fighterNumber].yTranslation);
    const fighterPolygon = UserSprite.previewPolygons[fighterNumber];
    WHUtil.drawScaledPoly(
      context,
      fighterPolygon,
      UserSprite.fighterData[fighterNumber].shipScale,
    );
    context.translate(0, -UserSprite.fighterData[fighterNumber].yTranslation);
    if (UserSprite.fighterData[fighterNumber].trackingCannons >= 1) {
      context.beginPath();
      context.arc(0, 0, 5, 0, 2 * Math.PI);
      context.fill();
      context.fillStyle = "black";
      context.beginPath();
      context.arc(0, 0, 5, -Math.PI / 9, (2 * Math.PI) / 9);
      context.fill();
    }
    context.translate(-x, -y);
  }

  processClick(event) {
    if (this.mode !== "waiting") return;
    // Convert page pixels back into logical coordinates after a CSS resize.
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = (event.clientX - box.left) * VIEW.width / box.width - this.intro_shipX;
    const y = (event.clientY - box.top) * VIEW.height / box.height - this.intro_shipY;
    if (x < 0 || x >= SHIP_COUNT * SHIP_CELL || y < 0 || y >= SHIP_CELL) return;
    this.userShipType = Math.floor(x / SHIP_CELL);
    this.zoomInIntro = 0;
    this.waitTicks = WAIT_TICKS_PER_DRAW;
    this.user.shipType = this.userShipType;
    this.user.userSprite.removeSelf();
    this.spawnShip();
    this.sendState();
  }

  spawnShip() {
    // Start just outside the orbit so a warping portal cannot overlap the ship.
    const ship = new UserSprite(this.world.width / 2,
      this.world.height / 2 + this.orbitDistance + 100, this.userShipType, this);
    this.user.userSprite = ship;
    ship.addSelf();
    ship.setUser(this.user.userId);
  }

  /**
   * draw a powerup image from the powerup graphics
   */
  drawPowerups(context) {
    // get the image
    let img = WHUtil.smallPowerups;
    let imgWidth = 21;
    let imgHeight = 17;

    // the powerup array contains numbers,
    // reference the PowerupSprite smallConversionTypes array
    // get the offset of the
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );
    for (let i = user.numPowerups - 1; i >= 0; i--) {
      let powerupNumber = user.powerups[i];
      // subtract 6 from the number, if the number is less than or equal to 0, set it to 0
      const shiftedNumber = powerupNumber - 6;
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
        i * 23,
        0,
        imgWidth,
        imgHeight - 2,
      );
    }
  }

  drawIntro(context) {
    // add a mouse listener to the canvas
    // light gray
    context.fillStyle = "#C0C0C0";
    context.fillRect(
      this.introX,
      this.introY,
      this.intro.width,
      this.intro.height,
    );

    context.fillStyle = "white";
    context.font = "14px helvetica";
    context.fillText(
      "yawc Ship Selection",
      this.introX + 100,
      this.introY + 16,
    );

    context.font = "12px helvetica";
    context.fillText(
      "Choose a ship by clicking on it.",
      this.introX + 100,
      this.introY + 28,
    );

    context.fillStyle = "gray";
    context.fillRect(this.intro_shipX, this.intro_shipY, 400, 50);

    context.lineWidth = 1;
    context.strokeStyle = this.color;
    context.strokeRect(this.intro_shipX, this.intro_shipY, 400, 50);

    // draw ships
    for (let i = 0; i < SHIP_COUNT; i++) {
      context.strokeStyle = this.color;
      context.fillStyle = this.color;
      this.drawFighter(
        context,
        i,
        this.intro_shipX + i * 50 + 25,
        // this.intro_shipY + (i / 8) * 50 + 25
        this.intro_shipY + 25,
      );
    }

    // ship descriptions
    let n2 = this.intro_shipX + (this.userShipType % SHIP_COUNT) * 50 + 25;
    let n3 = this.intro_shipY + 25;
    let n4 = this.intro_shipY + 50 + 10;
    let n5 = this.intro_shipX + 200;

    context.beginPath();
    context.strokeStyle = "black";

    context.arc(n2, n3, 15, 0, 2 * Math.PI);
    context.moveTo(n2, n3 + 15);
    context.lineTo(n2, n4);
    context.lineTo(n5, n4);
    context.lineTo(n5, n4 + 10);

    context.stroke();
    context.strokeRect(
      n5 - 50,
      n4 + 10,
      this.introX + 410 - (n5 - 50) - 15,
      this.introY + 260 - n4 - 15,
    );

    let array = UserSprite.shipDescriptions[this.userShipType];
    let n6 = n5 - 40;
    let n7 = n4 + 10;
    context.beginPath();
    context.fillStyle = "white";
    context.textAlign = "left";
    for (let i = 1; i < array.length; i++) {
      context.fillText(array[i], n6, n7 + i * 12);
    }

    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );

    context.strokeStyle = user.color;
    context.fillStyle = user.color;
    context.translate(this.introX + 75, this.introY + 180);
    const polygon = UserSprite.previewPolygons[this.userShipType];
    WHUtil.drawScaledPoly(context, polygon, this.zoomInIntro);

    context.translate(-(this.introX + 75), -(this.introY + 180));
    context.fillStyle = "white";
    context.fillText(array[0], this.introX + 10, this.introY + 110);
  }

  // add the powerup to the user's powerups
  // send a network message showing that the user got the powerup
  addPowerup(powerupType) {
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );
    if (user.numPowerups >= 5) {
      return;
    }
    user.powerups[user.numPowerups++] = powerupType;
    this.refreshUserBar = true;
    this.sendEvent(`got the ${PowerupSprite.names[powerupType]} powerup`);
  }

  addIncomingPowerup(portalSprite, powerupType, fromUserId, b2) {
    if (portalSprite == null) {
      return;
    }
    portalSprite.genBadPowerupEffect(powerupType, fromUserId, b2);
    this.incomingCycle = 40;
    this.incomingIconCycle = 160;
    this.incomingWhoStack[this.incomingIconIndex] = fromUserId;
    // The sender can leave while the banner is still visible.
    this.incomingSlot = portalSprite.slot;
    this.currentShade = 0;
    this.incomingTypeStack[this.incomingIconIndex] = powerupType;
    this.incomingIconIndex = Math.min(29, this.incomingIconIndex + 1);
    if (powerupType == 14) {
      this.incomingNukeCycle = 40;
    }
  }

  usePowerup(powerupType, upgradeLevel, toUserId, shotId) {
    // stream.writeByte(107);
    const packet = {
      type: "sendPowerup",
      shotId,
      powerupType,
      toUserId,
      upgradeLevel,
    };
    this.gameNetLogic.network?.sendPacket(packet);
  }

  sendUserDestroyed(killedBy) {
    // send a packet showing that the game is over
    // stream.writeByte(110);
    const packet = {
      type: "userDestroyed",
      killedBy,
    };
    this.gameNetLogic.network?.sendPacket(packet);
  }


  /**
   * handles the game packet receipt
   */
  handleGamePacket(gamePacket) {
    const type = gamePacket.type;
    switch (type) {
      case "teamChange": {
        const logic = this.gameNetLogic;
        const current = logic.clientRoomManager.getRoomById(logic.roomId);
        const user = logic.clientUserManager.users.get(current?.userIds[gamePacket.slot]);
        if (!user || ![1, 2].includes(gamePacket.teamId)) return;
        user.teamId = gamePacket.teamId;
        if (user.userId === logic.userId) {
          this.teamId = user.teamId;
          const select = logic.gamePanel?.roomPanel?.teamSelect;
          if (select) select.value = String(user.teamId);
        }
        this.requestSidebar(true);
        break;
      }
      case "startGame":
        if (this.gameNetLogic.roomId !== gamePacket.roomId) {
          return;
        }

        const room = this.gameNetLogic.clientRoomManager.getRoomById(
          this.gameNetLogic.roomId,
        );

        // A background tab may still be displaying the previous round.
        if (this.mode === "gameOver") this.reset();
        const users = this.gameNetLogic.clientUserManager.users;
        room.userIds.forEach((id, slot) => {
          if (id == null) return;
          const player = users.get(id);
          player.reset();
          const selected = gamePacket.shipTypes?.[slot];
          if (isShipType(selected)) player.shipType = selected;
          if (gamePacket.teams) player.teamId = gamePacket.teams[slot];
        });
        // A click near the countdown boundary may arrive after the server started.
        if (this.user.shipType !== this.userShipType && isShipType(this.user.shipType)) {
          this.userShipType = this.user.shipType;
          this.user.userSprite.removeSelf();
          this.spawnShip();
        }
        this.teamId = users.get(this.gameNetLogic.userId).teamId;
        const opponents = room.userIds.filter((id) =>
          id != null && id !== this.gameNetLogic.userId &&
          (!room.isTeamRoom || users.get(id).teamId !== this.teamId)
        );
        this.totalOpposingUsers = opponents.length;
        for (const id of room.userIds) {
          if (id == null) continue;
          const user = users.get(id);
          const index = opponents.indexOf(id);
          user.portalSprite = index < 0 ? null :
            new PortalSprite(index * 360 / opponents.length, this, user);
          user.portalSprite?.addSelf();
        }

        // Waiting for opponents must not advance difficulty or spawn timers.
        this.resetClock();
        this.mode = "playing";
        this.requestSidebar(true);
        this.refreshUserBar = true;
        this.gameOver = false;
        break;

      // userState communicates the health and the powerups
      // that a user has
      case "userState": {
        // don't update if it is a game over
        if (this.gameOver) {
          return;
        }

        // do not update the userState if this is the user
        if (this.gameNetLogic.userId == gamePacket.userId) {
          return;
        }

        const user = this.gameNetLogic.clientUserManager.users.get(
          gamePacket.userId,
        );
        if (!user || user.gameOver || user.slot !== gamePacket.slot ||
            this.room.userIds[user.slot] !== gamePacket.userId ||
            !Number.isFinite(gamePacket.healthPercent) || gamePacket.healthPercent < 0 ||
            gamePacket.healthPercent > 100 || !Array.isArray(gamePacket.powerups) ||
            gamePacket.powerups.length > 5 || !Number.isInteger(gamePacket.numPowerups) ||
            gamePacket.numPowerups < 0 || gamePacket.numPowerups > gamePacket.powerups.length) return;
        user.readState(gamePacket);
        this.requestSidebar();
        break;
      }

      // userEvets are text messages that are displayed across other
      // people's screens
      case "userEvent": {
        const userMessage = gamePacket.eventString;
        while (this.userMessages.length >= 2) {
          this.userMessages.shift();
        }
        this.userMessages.push(userMessage);
        this.lastCycleForMessages = this.cycle + 200;
        break;
      }

      case "gameEnd": {
        const isTeamRoom = gamePacket.isTeamRoom;
        const winnerSlot = gamePacket.winnerSlot;

        const room = this.gameNetLogic.clientRoomManager.getRoomById(
          this.gameNetLogic.roomId,
        );

        this.mode = "gameOver";
        this.gameOverCycle = 0;
        this.requestSidebar(true);

        room.userIds.forEach((id, slot) => {
          if (id == null) return;
          const player = this.gameNetLogic.clientUserManager.users.get(id);
          if (gamePacket.wins) player.wins = gamePacket.wins[slot];
          if (gamePacket.kills) player.kills = gamePacket.kills[slot];
          player.refresh = true;
        });
        if (winnerSlot === -1) {
          this.winningUserString = "DRAW";
        } else if (isTeamRoom) {
          this.winningUserString = ClientRoomManager.TEAM_NAMES[winnerSlot] + " WON";
          room.userIds.forEach((id, slot) => {
            if (id == null) return;
            const user = this.gameNetLogic.clientUserManager.users.get(id);
            user.gameOver = true;
          });
        } else {
          // not a team room
          // get the winning user's id
          const winningUserId = room.getUserId(winnerSlot);
          const winningUser = this.gameNetLogic.clientUserManager.users.get(
            winningUserId,
          );
          if (!winningUser) return;
          if (this.gameNetLogic.userId === winningUser.userId) {
            this.winningUserString = "YOU WON";
          } else {
            this.winningUserString = `${winningUser.username} WON`;
          }
          if (!gamePacket.wins) winningUser.wins++;
          winningUser.gameOver = true;
          this.refreshUserBar = true;
        }
        break;
      }

      case "userDestroyed": {
        let destroyedUserId = gamePacket.destroyedUserId;
        const destroyedUser = this.gameNetLogic.clientUserManager.users.get(
          destroyedUserId,
        );

        if (!destroyedUser || destroyedUser.gameOver) return;
        const killerId = this.room.getUserId(gamePacket.killerSlot);
        const killer = this.gameNetLogic.clientUserManager.users.get(killerId);
        if (killer && killer !== destroyedUser) {
          killer.kills = gamePacket.killCount ?? killer.kills + 1;
          killer.refresh = true;
        }
        this.requestSidebar();
        this.refreshUserBar = true;
        destroyedUser.gameOver = true;
        if (destroyedUserId == this.gameNetLogic.userId) {
          this.releaseControls();
          return;
        }
        destroyedUser.refresh = true;
        if (destroyedUser.portalSprite != null) {
          destroyedUser.portalSprite.killSelf();
        }
        destroyedUser.healthPercent = 0;

        break;
      }

      case "receivePowerup": {
        const powerupType = gamePacket.powerupType;
        const fromUserId = gamePacket.fromUserId;
        const toUserId = gamePacket.toUserId;
        const upgradeLevel = gamePacket.b2 ?? 0;

        // check that the game is not over for now
        if (this.gameOver) {
          return;
        }

        // if the current user is not the destination user
        // do not generate the powerup
        if (toUserId != this.gameNetLogic.userId) {
          return;
        }

        // get the portalSprite for the fromUser
        const fromUser = this.gameNetLogic.clientUserManager.users.get(
          fromUserId,
        );

        this.addIncomingPowerup(
          fromUser?.portalSprite,
          powerupType,
          fromUserId,
          upgradeLevel,
        );
        break;
      }
    }
  }

  // combination of writeState and updateState
  /**
   * Send the user's current information
   */
  sendState() {
    if (this.batchingState) {
      this.statePending = true;
      return;
    }
    // get the state from the clientUser
    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );
    const packet = user.getUserState();
    this.gameNetLogic.network?.sendPacket(packet);
  }

  // combination of writeEvent and updateEvent
  sendEvent(eventString) {
    // stream.writeByte(109);
    const packet = {
      type: "userEvent",
      eventString: `${this.gameNetLogic.username} ${eventString}`,
    };
    this.gameNetLogic.network?.sendPacket(packet);
  }

  drawTeamButton(context, s, color, color2, n, n2, n3, n4) {
    WHUtil.setColor(context, color);
    context.lineWidth = 1;
    context.roundRect(n + 1, n2, n4 - 2 - n, 15, n3, n3);
    context.fill();

    context.strokeStyle = color2;
    context.roundRect(n + 1, n2, n4 - 2 - n, 15, n3, n3);
    context.stroke();

    context.font = "12px helvetica";
    this.drawCenteredText2(context, s, n2 + 13, n, n4 - n);
  }

  /**
   * Draw the bar on the right side of the screen
   * containing the other players, their stats,
   * powerups, and health
   * @param {*} context
   * @param {Boolean} forceRefresh
   * @returns
   */
  // user bar on the right side of the screen
  drawOtherBar(context, forceRefresh) {
    this.refreshOtherBar = false;
    if (forceRefresh) {
      context.strokeStyle = "black";
      context.fillStyle = "black";
      context.fillRect(0, 0, 144, 474);
    }

    // get the room
    const room = this.gameNetLogic.clientRoomManager.getRoomById(
      this.gameNetLogic.roomId,
    );
    if (!room) return;
    // The player rows draw their own team markers.
    let offset = 0;
    for (const id of room.userIds) {
      if (id == null || id === this.gameNetLogic.userId) continue;
      const user = this.gameNetLogic.clientUserManager.users.get(id);
      if (forceRefresh || user.refresh) {
        context.save();
        context.translate(0, offset);
        user.draw(context, 143, user.userHeight - 1);
        context.restore();
      }
      offset += user.userHeight;
    }
  }

  /**
   * Draw the top user status bar,
   * change the color if the game is over
   *
   * Bar across the top of the screen with the user's
   * information, ship upgrades,  and the powerups
   */
  drawUserBar(context) {
    this.refreshUserBar = false;

    const user = this.gameNetLogic.clientUserManager.users.get(
      this.gameNetLogic.userId,
    );

    context.fillStyle = this.gameOver ? "gray" : "black";
    context.beginPath();
    context.fillRect(0, 0, 430, 49);
    context.strokeStyle = user.color;
    context.strokeRect(0, 0, 429, 48);
    context.font = "12px helvetica";
    context.lineWidth = 1;

    if (user.userSprite != null) {
      WHUtil.setColor(context, "white");
      context.fillText(this.gameNetLogic.username, 7, 10);

      const yOffset = 19;
      context.roundRect(-20, yOffset, 144, yOffset + 50, 20, 20);
      context.stroke();
      context.textAlign = "left";
      context.fillText("Powerups", 7, yOffset + 12);
      if (user.numPowerups > 0) {
        context.translate(5, yOffset + 14);
        this.drawPowerups(context);
        context.translate(-5, -yOffset - 14);
      }
      context.translate(110, 0);
      user.userSprite.drawPermanentPowerups(context);
      context.translate(-110, 0);
    }
    let n2 = 370;
    let n3 = n2 - 10;
    WHUtil.setColor(context, "white");

    context.beginPath();
    context.moveTo(n3, 0);
    context.lineTo(n3, 90);
    context.stroke();

    context.fillText("History", n2, 12);
    context.fillText(`Wins: ${user.wins}`, n2, 28);
    context.fillText(`Kills: ${user.kills}`, n2, 42);
  }

  getTimeElapsed() {
    return this.cycle * 1000 / TICKS_PER_SECOND;
  }
}

import { render, draw, drawPointers, drawEnemyTeamShape, drawTeamShape } from "./game/GameRenderer.js";
import { doCollisions } from "./game/CollisionSystem.js";
import { drawOtherBar, drawUserBar, drawStats } from "./game/HUDRenderer.js";
import { TICKS_PER_SECOND, WAIT_TICKS_PER_DRAW, resetClock, takeSteps } from "./game/GameClock.js";
import { InputController, releaseControls, onkeyup, onkeydown, processClick } from "./game/InputController.js";
import { VIEW } from "./game/GameLayout.js";
import { isShipType } from "./ShipType.js";
import { ClientRoomManager } from "./ClientRoomManager.js";
import { Rectangle } from "./Rectangle.js";
import { SpriteColors } from "./SpriteColors.js";
import { WHUtil } from "./WHUtil.js";
import { PortalSprite } from "./sprites/PortalSprite.js";
import { PowerupSprite } from "./sprites/PowerupSprite.js";
import { UserSprite } from "./sprites/UserSprite.js";
import { WallCrawlerSprite } from "./sprites/WallCrawlerSprite.js";

const PREVIEW_SHADE_TICKS = 40;
const PREVIEW_ZOOM_TICKS = 50;
const INCOMING_BANNER_TICKS = 40;
const GAME_OVER_TICKS = 2 * TICKS_PER_SECOND;

// Dimensions and orbit radii in world pixels, indexed by server board size.
const ARENAS = [
  null,
  { width: 1280, height: 960, orbit: 150 },
  { width: 1600, height: 1120, orbit: 240 },
  { width: 1920, height: 1280, orbit: 280 },
];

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

    this.orbitDistance = 240;

    this.borderShades = new Array(6);

    // Map insertion order determines behavior and collision priority.
    this.allSprites = new Map();
    this.badGuys = new Map();
    this.goodGuys = new Map();

    // track the total number of bullets here
    this.nBullets = 0;

    this.mode = "waiting";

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

    this.tick = this.gameLoop.bind(this);
    this.controls = new InputController(this);
    this.frame = null;
  }

  start() {
    if (this.frame !== null) return;
    this.reset();
    this.controls.attach(this.canvas);
    this.frame = window.requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.controls.detach(this.canvas);
    this.releaseControls();
    this.user.userSprite = null;
    for (const id of this.room.userIds) {
      const player = this.gameNetLogic.clientUserManager.users.get(id);
      if (player) player.portalSprite = null;
    }
  }

  releaseControls() {
    releaseControls(this);
  }

  onkeyup(e) {
    onkeyup(this, e);
  }

  onkeydown(e) {
    onkeydown(this, e);
  }

  prepareCanvas() {
    const panel = this.gameNetLogic.gamePanel.roomPanel;
    this.canvas = panel.gameCanvas;
    this.userStatusCanvas = panel.userStatusCanvas;
    this.otherStatusCanvas = panel.otherStatusCanvas;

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
    render(this);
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
    this.incomingSlot = null;
    this.currentShade = 0;
    this.incomingTypeStack = [];
    this.incomingIconIndex = 0;
    this.incomingNukeCycle = 0;

    this.flashScreenColor = "black";

    // Clear elimination flags before accepting ship choices for the rematch.
    for (const id of this.room.userIds) {
      if (id != null) this.gameNetLogic.clientUserManager.users.get(id).reset();
    }

    this.gameOver = false;
    this.refreshUserBar = true;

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
    resetClock(this);
  }

  gameLoop(timeStamp) {
    if (this.frame === null || this.gameNetLogic.roomId !== this.room.roomId) return;
    this.advanceFrame(timeStamp);
    this.frame = window.requestAnimationFrame(this.tick);
  }

  /** Advance the simulation from a monotonic animation timestamp in milliseconds. */
  advanceFrame(timeStamp) {
    const steps = takeSteps(this, timeStamp);
    if (!steps) return;

    if (this.mode === "waiting") {
      // Preview animation uses simulation time, even at 20 draws per second.
      this.waitTicks += steps;
      this.currentFighterShade = (this.currentFighterShade + steps) % PREVIEW_SHADE_TICKS;
      const zoom = UserSprite.fighterData[this.userShipType].zoomScale;
      this.zoomInIntro = Math.min(zoom, this.zoomInIntro + steps * zoom / PREVIEW_ZOOM_TICKS);
      if (this.waitTicks < WAIT_TICKS_PER_DRAW) return;
      this.waitTicks %= WAIT_TICKS_PER_DRAW;
      this.requestSidebar();
    } else if (this.mode === "gameOver") {
      this.gameOverCycle += steps;
      if (this.gameOverCycle >= GAME_OVER_TICKS) this.reset();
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
    if (this.showStats) drawStats(this, timeStamp);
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
      }
    }
  }

  doBehavior() {
    for (const sprite of this.allSprites.values()) {
      if (sprite.shouldRemoveSelf) {
        sprite.removeSelf();
      } else {
        sprite.behave();
      }
    }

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
    doCollisions(this);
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

  // remove all the zappable sprites on the screen
  clearScreen() {
    this.flashScreenColor = "white";
    this.badGuys.forEach((sprite) => {
      if (sprite.inView && (!sprite.indestructible || sprite.zappable)) {
        sprite.killSelf();
      }
    });
  }

  draw(context) {
    draw(this, context);
  }

  /**
   * Initialize the border shade
   *
   * @param {import("./ClientUser.js").ClientUser} user
   */
  initBorderShade(user) {
    // initialize the border shade color
    if (user.color != null) {
      // Each successive border stripe uses a quarter of the previous intensity.
      const DARKER_FACTOR = 0.251;
      this.borderShades[0] = user.color;
      for (let i = 0; i < this.borderShades.length - 1; i++) {
        // get the rgb values of the color
        let curColorRGB = WHUtil.nameToRGB(this.borderShades[i]);
        let rgb = curColorRGB.replace(/[^\d,]/g, "").split(",");
        let tempColor = `rgb(${rgb[0] * DARKER_FACTOR}, ${
          rgb[1] * DARKER_FACTOR
        }, ${rgb[2] * DARKER_FACTOR})`;
        this.borderShades[i + 1] = tempColor;
      }
    }
  }

  drawPointers(context, viewportRect) {
    drawPointers(this, context, viewportRect);
  }

  drawEnemyTeamShape(context, x, y) {
    drawEnemyTeamShape(this, context, x, y);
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

  drawCenteredText2(context, text, y, xOffset, elementWidth) {
    context.textAlign = "center";
    context.fillText(text, xOffset + elementWidth / 2, y);
  }

  drawTeamShape(context, x, y) {
    drawTeamShape(this, context, x, y);
  }

  processClick(event) {
    processClick(this, event);
  }

  spawnShip() {
    // Start just outside the orbit so a warping portal cannot overlap the ship.
    const ship = new UserSprite(this.world.width / 2,
      this.world.height / 2 + this.orbitDistance + 100, this.userShipType, this);
    this.user.userSprite = ship;
    ship.addSelf();
    ship.setUser(this.user.userId);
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
    this.gameNetLogic.effects?.play("incoming");
    this.incomingCycle = INCOMING_BANNER_TICKS;
    this.incomingIconCycle = 160;
    // The sender can leave while the banner is still visible.
    this.incomingSlot = portalSprite.slot;
    this.currentShade = 0;
    this.incomingTypeStack[this.incomingIconIndex] = powerupType;
    this.incomingIconIndex = Math.min(29, this.incomingIconIndex + 1);
    if (powerupType == 14) {
      this.incomingNukeCycle = INCOMING_BANNER_TICKS;
    }
  }

  usePowerup(powerupType, upgradeLevel, toUserId, shotId) {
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
          logic.gamePanel?.roomPanel?.setTeam?.(user.teamId);
        }
        this.requestSidebar(true);
        break;
      }
      case "startGame": {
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
        this.roundKills = this.user.kills;
        this.roundWins = this.user.wins;
        this.gameNetLogic.effects?.play("portal");
        this.mode = "playing";
        this.requestSidebar(true);
        this.refreshUserBar = true;
        this.gameOver = false;
        break;

      }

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
        const session = this.gameNetLogic.session;
        if (session && this.mode === "playing") {
          const slot = this.user.slot;
          session.rounds++;
          session.wins += Math.max(0, (gamePacket.wins?.[slot] ?? this.user.wins) - this.roundWins);
          session.kills += Math.max(0, (gamePacket.kills?.[slot] ?? this.user.kills) - this.roundKills);
          this.gameNetLogic.gamePanel.lobbyPanel.showStats(session);
        }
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
          room.userIds.forEach((id) => {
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

  sendEvent(eventString) {
    const packet = {
      type: "userEvent",
      eventString: `${this.gameNetLogic.username} ${eventString}`,
    };
    this.gameNetLogic.network?.sendPacket(packet);
  }

  drawOtherBar(context, forceRefresh) {
    drawOtherBar(this, context, forceRefresh);
  }

  drawUserBar(context) {
    drawUserBar(this, context);
  }

  getTimeElapsed() {
    return this.cycle * 1000 / TICKS_PER_SECOND;
  }
}

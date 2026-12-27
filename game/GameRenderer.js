import { SHIP_COUNT } from "../ShipType.js";
import { ClientRoomManager } from "../ClientRoomManager.js";
import { ClientUser } from "../ClientUser.js";
import { WHUtil } from "../WHUtil.js";
import { UserSprite } from "../sprites/UserSprite.js";
import { SHIP_CELL } from "./GameLayout.js";

/** Paint the latest simulation state once, even after several catch-up ticks. */
export function render(game) {
  game.draw(game.context);

  if (game.mode == "waiting") {
    // ship selection area
    drawIntro(game, game.context);

    const room = game.gameNetLogic.clientRoomManager.getRoomById(
      game.gameNetLogic.roomId,
    );

    if (room != null) {
      // if the game is already playing, wait for the next game
      if (room.status == "playing") {
        drawStrings(game, game.context, "Waiting for", "Next Game");
      } else if (room.status == "countdown") {
        drawStrings(game, game.context, "Countdown", "" + room.countdown);
      } else if (room.numUsers() < 2) {
        drawStrings(game, game.context, "Waiting for", "More Users");
      } else {
        drawStrings(game, game.context, "Press Play Button", "To Start");
      }
    }
  }

  // refresh the user bar after getting a powerup
  if (game.refreshUserBar) {
    game.drawUserBar(game.userStatusContext);
  }
  if (game.refreshOtherBar) {
    game.drawOtherBar(game.otherStatusContext, game.refreshAll);
    game.refreshAll = false;
  }
}

export function draw(game, context) {
  // get the user object
  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );
  if (user.userSprite != null) {
    // get the viewable area for the user
    let viewportRect = user.userSprite.getViewportRect();

    context.clearRect(0, 0, game.canvas.width, game.canvas.height);
    context.fillStyle = "black";
    context.fillRect(0, 0, game.canvas.width, game.canvas.height);

    const reduced = game.gameNetLogic.effects?.reduced;
    if (!reduced) drawStars(game, context, "gray", game.narrowStar);
    // draw pointers to other wormholes
    game.drawPointers(context, viewportRect);
    context.translate(-viewportRect.x, -viewportRect.y);
    drawBorder(game, context);
    if (!reduced) drawStars(game, context, "white", game.star);
    drawRing(game, context);

    const room = game.gameNetLogic.clientRoomManager.getRoomById(
      game.gameNetLogic.roomId,
    );
    if (user.teamId != 0 && room.isTeamRoom && !game.gameOver) {
      drawTeamMarkers(game, context);
    }

    for (const sprite of game.allSprites.values()) {
      const visible = game.mode === "playing"
        ? sprite.inView
        : sprite.inViewingRect(viewportRect);
      if (visible && !sprite.shouldRemoveSelf) sprite.drawSelf(context);
    }

    context.translate(viewportRect.x, viewportRect.y);

    if (game.incomingCycle > 0) {
      context.font = "40px helvetica";

      context.textAlign = "center";
      context.strokeStyle =
        game.colors.colors[game.incomingSlot]?.[game.currentShade % 20] ??
          "white";
      context.strokeText("I N C O M I N G", game.board.width / 2, 200);
      if (game.incomingNukeCycle > 0) {
        context.strokeText("N U K E", game.board.width / 2, 240);
      }
    }

    for (let i = 0; i < game.incomingIconIndex; i++) {
      WHUtil.drawSmallPowerup(
        context,
        game.incomingTypeStack[i],
        2,
        i * 15 + 31,
      );
    }

    // draw the winning user string
    if (game.winningUserString != null) {
      context.beginPath();
      context.font = "40px helvetica";
      context.textAlign = "center";
      context.fillStyle = "white";
      // put the text on the center of the board
      context.fillText("GAME OVER!", game.board.width / 2, 100);
      context.fillText(game.winningUserString, game.board.width / 2, 150);
    }

    // draw the userMessages
    context.fillStyle = "white";
    context.font = "12px helvetica";
    context.textAlign = "left";
    for (let n = 0; n < game.userMessages.length; n++) {
      context.fillText(game.userMessages[n], 10, 20 * (n + 1));
    }
  }
  if (user.teamId != 0) {
    context.font = "12px helvetica";
    context.textAlign = "left";
    context.fillStyle = ClientRoomManager.TEAM_COLORS[user.teamId];
    context.fillText(
      `${ClientRoomManager.TEAM_NAMES[user.teamId]} member`,
      game.board.width - 135,
      13,
    );
  }
  context.strokeStyle = "white";
  context.strokeRect(0, 0, game.board.width - 1, game.board.height - 1);
}

export function drawPointers(game, context, viewportRect) {
  const room = game.gameNetLogic.clientRoomManager.getRoomById(
    game.gameNetLogic.roomId,
  );
  for (let i = 0; i < room.userIds.length; i++) {
    if (room.userIds[i] != null) {
      const user = game.gameNetLogic.clientUserManager.users.get(
        room.userIds[i],
      );

      if (user.isPlaying()) {
        let dx = user.portalSprite.x - game.user.userSprite.x;
        let dy = user.portalSprite.y - game.user.userSprite.y;
        // Show the arrow as soon as the portal center leaves either axis.
        if (!viewportRect.contains(user.portalSprite.x, user.portalSprite.y)) {
          const hyp = Math.hypot(dx, dy);
          let tipDx = (180 * dx) / hyp;
          let tipDy = (180 * dy) / hyp;
          let tipX = tipDx + game.viewport.width / 2;
          let tipY = tipDy + game.viewport.height / 2;

          const angle = Math.atan(dy / dx);
          let baseRadius = 171;
          if (dx < 0) {
            baseRadius = -baseRadius;
          }
          let leftAngle = angle + 0.04;
          let rightAngle = angle - 0.04;
          let leftX = baseRadius * Math.cos(leftAngle) +
            game.viewport.width / 2;
          let leftY = baseRadius * Math.sin(leftAngle) +
            game.viewport.height / 2;
          let rightX = baseRadius * Math.cos(rightAngle) +
            game.viewport.width / 2;
          let rightY = baseRadius * Math.sin(rightAngle) +
            game.viewport.height / 2;

          context.strokeStyle = user.color;
          context.lineWidth = 1;
          context.beginPath();
          context.moveTo(tipX, tipY);
          context.lineTo(
            tipDx * 0.9 + game.viewport.width / 2,
            tipDy * 0.9 + game.viewport.height / 2,
          );

          context.moveTo(tipX, tipY);
          context.lineTo(leftX, leftY);

          context.moveTo(tipX, tipY);
          context.lineTo(rightX, rightY);

          context.moveTo(rightX, rightY);
          context.lineTo(leftX, leftY);
          context.stroke();
        }
      }
    }
  }
}

export function drawEnemyTeamShape(game, context, x, y) {
  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );
  if (user.teamId != 0) {
    ClientUser.drawTeamShape(context, x, y, 3 - user.teamId);
  }
}

export function drawTeamShape(game, context, x, y) {
  if (game.teamId != 0) {
    ClientUser.drawTeamShape(context, x, y, game.teamId);
  }
}

function drawStars(game, context, color, starLocations) {
  // set the color of the stars
  context.fillStyle = color;
  context.beginPath();
  for (let i = 0; i < starLocations.length; i++) {
    context.fillRect(
      starLocations[i][0],
      starLocations[i][1],
      game.starSize[i],
      game.starSize[i],
    );
  }
}

function drawRing(game, context) {
  context.strokeStyle = "gray";
  WHUtil.drawCenteredCircle(
    context,
    game.world.width / 2,
    game.world.height / 2,
    game.orbitDistance,
  );
}

function drawBorder(game, context) {
  // draw the outer border box
  context.lineWidth = 1;
  context.beginPath();
  for (let i = 0; i < game.borderShades.length; i++) {
    context.strokeStyle = game.borderShades[i];
    context.strokeRect(
      -i,
      -i,
      game.world.width + i * 2,
      game.world.height + i * 2,
    );
  }
}

function drawIntro(game, context) {
  context.textAlign = "center";
  context.fillStyle = "#343039";
  context.fillRect(
    game.introX,
    game.introY,
    game.intro.width,
    game.intro.height,
  );

  context.fillStyle = "white";
  context.font = "14px helvetica";
  context.fillText(
    "Ship selection",
    game.introX + game.intro.width / 2,
    game.introY + 16,
  );

  context.font = "12px helvetica";
  context.fillText(
    "Choose a ship by clicking on it.",
    game.introX + game.intro.width / 2,
    game.introY + 28,
  );

  context.fillStyle = "gray";
  context.fillRect(
    game.intro_shipX,
    game.intro_shipY,
    SHIP_COUNT * SHIP_CELL,
    SHIP_CELL,
  );

  context.lineWidth = 1;
  context.strokeStyle = game.color;
  context.strokeRect(
    game.intro_shipX,
    game.intro_shipY,
    SHIP_COUNT * SHIP_CELL,
    SHIP_CELL,
  );

  // draw ships
  for (let i = 0; i < SHIP_COUNT; i++) {
    context.strokeStyle = game.color;
    context.fillStyle = game.color;
    drawFighter(
      game,
      context,
      i,
      game.intro_shipX + i * SHIP_CELL + SHIP_CELL / 2,
      game.intro_shipY + SHIP_CELL / 2,
    );
  }

  // ship descriptions
  let shipX = game.intro_shipX + (game.userShipType % SHIP_COUNT) * SHIP_CELL +
    SHIP_CELL / 2;
  let shipY = game.intro_shipY + SHIP_CELL / 2;
  let lineY = game.intro_shipY + SHIP_CELL + 10;
  let centerX = game.intro_shipX + SHIP_COUNT * SHIP_CELL / 2;

  context.beginPath();
  context.strokeStyle = "black";

  context.arc(shipX, shipY, 15, 0, 2 * Math.PI);
  context.moveTo(shipX, shipY + 15);
  context.lineTo(shipX, lineY);
  context.lineTo(centerX, lineY);
  context.lineTo(centerX, lineY + 10);

  context.stroke();
  context.strokeRect(
    centerX - 50,
    lineY + 10,
    game.introX + game.intro.width - (centerX - 50) - 15,
    game.introY + game.intro.height - lineY - 15,
  );

  let description = UserSprite.shipDescriptions[game.userShipType];
  const textX = centerX - 40;
  const textY = lineY + 10;
  context.beginPath();
  context.fillStyle = "white";
  context.textAlign = "left";
  for (let i = 1; i < description.length; i++) {
    context.fillText(description[i], textX, textY + i * 12);
  }

  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );

  context.strokeStyle = user.color;
  context.fillStyle = user.color;
  context.translate(game.introX + 75, game.introY + 180);
  const polygon = UserSprite.previewPolygons[game.userShipType];
  WHUtil.drawScaledPoly(context, polygon, game.zoomInIntro);

  context.translate(-(game.introX + 75), -(game.introY + 180));
  context.fillStyle = "white";
  context.fillText(description[0], game.introX + 10, game.introY + 110);
}

function drawFighter(game, context, fighterNumber, x, y) {
  context.translate(x, y);

  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );

  // draw all of the fighters
  // do not limit by permissions
  context.fillStyle = game.colors.colors[user.slot][2];
  context.strokeStyle = game.colors.colors[user.slot][2];
  if (game.userShipType == fighterNumber) {
    context.fillStyle =
      game.colors.colors[user.slot][Math.floor(game.currentFighterShade / 2)];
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

function drawTeamMarkers(game, context) {
  let enemyTeam = 3 - game.teamId;

  let color = ClientRoomManager.TEAM_COLORS[enemyTeam];
  const boardCenterX = game.world.width / 2;
  const boardCenterY = game.world.height / 2;
  context.strokeStyle = color;
  context.fillStyle = color;

  // get the room
  const room = game.gameNetLogic.clientRoomManager.getRoomById(
    game.gameNetLogic.roomId,
  );

  for (let i = 0; i < room.userIds.length; ++i) {
    if (room.userIds[i] != null) {
      const user = game.gameNetLogic.clientUserManager.users.get(
        room.userIds[i],
      );
      let portalSprite = user.portalSprite;

      if (
        portalSprite != null &&
        !portalSprite.shouldRemoveSelf &&
        user.teamId != game.teamId
      ) {
        let dx = portalSprite.x - boardCenterX;
        let dy = portalSprite.y - boardCenterY;
        for (
          let segments = game.orbitDistance / 35, j = 0;
          j < segments - 1;
          j++
        ) {
          let x = boardCenterX + (dx / segments) * j;
          let y = boardCenterY + (dy / segments) * j;

          context.lineWidth = 1;
          WHUtil.setColor(context, ClientRoomManager.TEAM_COLORS[enemyTeam]);
          if (enemyTeam == 1) {
            context.strokeRect(x, y, 8, 8);
          } else {
            context.arc(x, y, 9, 0, 2 * Math.PI);
            context.stroke();
          }
        }
      }
    }
  }
}

function drawStrings(game, context, string1, string2) {
  let top = game.introY - 115;
  let titleY = top + 30;
  context.fillStyle = game.color;
  context.strokeStyle = game.color;
  context.lineWidth = 1;

  context.beginPath();
  context.roundRect(50, top, game.board.width - 100, 100, 30);
  context.fill();
  context.stroke();

  context.fillStyle = game.color == "blue" ? "white" : "black";
  context.strokeStyle = game.color == "blue" ? "white" : "black";
  drawCenteredText(game, context, "Yet Another Wormhole Clone", titleY);
  drawCenteredText(game, context, string1, titleY + 28);
  drawCenteredText(game, context, string2, titleY + 56);
}

function drawCenteredText(game, context, text, y) {
  context.font = "20px helvetica";
  context.textAlign = "center";
  game.drawCenteredText2(context, text, y, 0, game.board.width);
}

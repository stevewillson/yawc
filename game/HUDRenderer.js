import { WHUtil } from "../WHUtil.js";
import { VIEW } from "./GameLayout.js";

/** Only refresh dirty sidebar rows unless membership changed. */
export function drawOtherBar(game, context, forceRefresh) {
  game.refreshOtherBar = false;
  if (forceRefresh) {
    context.strokeStyle = "black";
    context.fillStyle = "black";
    context.fillRect(0, 0, 144, 474);
  }

  // get the room
  const room = game.gameNetLogic.clientRoomManager.getRoomById(
    game.gameNetLogic.roomId,
  );
  if (!room) return;
  // The player rows draw their own team markers.
  let offset = 0;
  for (const id of room.userIds) {
    if (id == null || id === game.gameNetLogic.userId) continue;
    const user = game.gameNetLogic.clientUserManager.users.get(id);
    if (forceRefresh || user.refresh) {
      context.save();
      context.translate(0, offset);
      user.draw(context, 143, user.userHeight - 1);
      context.restore();
    }
    offset += user.userHeight;
  }
}

export function drawUserBar(game, context) {
  game.refreshUserBar = false;

  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );

  context.fillStyle = game.gameOver ? "gray" : "black";
  context.beginPath();
  context.fillRect(0, 0, 430, 49);
  context.strokeStyle = user.color;
  context.strokeRect(0, 0, 429, 48);
  context.font = "12px helvetica";
  context.lineWidth = 1;

  if (user.userSprite != null) {
    WHUtil.setColor(context, "white");
    context.fillText(game.gameNetLogic.username, 7, 10);

    const yOffset = 19;
    context.roundRect(-20, yOffset, 144, yOffset + 50, 20, 20);
    context.stroke();
    context.textAlign = "left";
    context.fillText("Powerups", 7, yOffset + 12);
    if (user.numPowerups > 0) {
      context.translate(5, yOffset + 14);
      drawPowerups(game, context);
      context.translate(-5, -yOffset - 14);
    }
    context.translate(110, 0);
    user.userSprite.drawPermanentPowerups(context);
    context.translate(-110, 0);
  }
  let historyX = 370;
  let dividerX = historyX - 10;
  WHUtil.setColor(context, "white");

  context.beginPath();
  context.moveTo(dividerX, 0);
  context.lineTo(dividerX, 90);
  context.stroke();

  context.fillText("History", historyX, 12);
  context.fillText(`Wins: ${user.wins}`, historyX, 28);
  context.fillText(`Kills: ${user.kills}`, historyX, 42);
}

function drawPowerups(game, context) {
  const user = game.gameNetLogic.clientUserManager.users.get(
    game.gameNetLogic.userId,
  );
  for (let i = user.numPowerups - 1; i >= 0; i--) {
    WHUtil.drawSmallPowerup(context, user.powerups[i], i * 23, 0);
  }
}

export function drawStats(game, timeStamp) {
  game.statsStart ??= timeStamp;
  game.statsFrames = (game.statsFrames ?? 0) + 1;
  const elapsed = timeStamp - game.statsStart;
  if (elapsed >= 1000) {
    game.fps = Math.round(game.statsFrames * 1000 / elapsed);
    game.statsFrames = 0;
    game.statsStart = timeStamp;
  }
  const ctx = game.context;
  ctx.save();
  ctx.fillStyle = "white";
  ctx.font = "14px monospace";
  ctx.textAlign = "right";
  ctx.fillText(
    `${game.fps ?? "…"} FPS · ${game.allSprites.size} sprites`,
    VIEW.width - 12,
    36,
  );
  ctx.restore();
}

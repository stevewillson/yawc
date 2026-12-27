/** Traverse enemies first. Both collision handlers run before testing whether to stop. */
export function doCollisions(game) {
  for (const enemy of game.badGuys.values()) {
    if (enemy.shouldRemoveSelf || enemy.hasCollided) continue;
    for (const friendly of game.goodGuys.values()) {
      // Keep Map order and let special attacks such as nukes use their
      // own collision rules. Piercing hits can leave the enemy active.
      if (
        friendly.shouldRemoveSelf || friendly.hasCollided ||
        !enemy.isCollision(friendly)
      ) continue;
      friendly.setCollided(enemy);
      enemy.setCollided(friendly);
      if (enemy.hasCollided) break;
    }
  }
}

import { ClientUser } from "./ClientUser.js";

/** A profile refresh must preserve the player referenced by the active game. */
export class ClientUserManager {
  users = new Map();

  constructor(gameNetLogic) {
    this.gameNetLogic = gameNetLogic;
  }

  updateUser({ userId, username, clan, rank, icons }) {
    let user = this.users.get(userId);
    if (!user) {
      user = new ClientUser(this.gameNetLogic);
      user.userId = userId;
      this.users.set(userId, user);
    }
    Object.assign(user, { username, clan, rank, icons });
    return user;
  }

  removeUser(userId) {
    return this.users.delete(userId);
  }
}

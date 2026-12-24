import type { ServerUser } from "./ServerUser.ts";
import type { Server } from "./Server.ts";
export class ServerUserManager {
  server;
  users;

  constructor(server: Server) {
    this.server = server;
    this.users = new Map<string, ServerUser>();
  }

  usernameTaken(targetUsername: string) {
    // get the usernames and then test
    // to determine whether the target usernames
    // is in those usernames

    // let userValues = this.users.values();

    return this.users.values()
      .map((user) => user.username)
      .some((username) => username == targetUsername);
    // return this.usernames.has(username);
  }

  addUser(user: ServerUser) {
    this.users.set(user.userId, user);
  }

  removeUser(user: ServerUser) {
    // remove the user by the user's id
    this.users.delete(user.userId);
  }
}

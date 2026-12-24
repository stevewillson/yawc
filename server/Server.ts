import type { RoomStatusValue } from "./RoomStatus.ts";
import { ServerThread } from "./ServerThread.ts";
import { ServerUserManager } from "./ServerUserManager.ts";
import { ServerRoomManager } from "./ServerRoomManager.ts";

export class Server {
  clients;
  userManager;
  roomManager;

  constructor() {
    this.clients = new Map<string, ServerThread>();
    this.userManager = new ServerUserManager(this);
    this.roomManager = new ServerRoomManager(this);
  }

  listen(port = 6049, hostname = "0.0.0.0") {
    return Deno.serve({
      port,
      hostname,
      handler: this.process.bind(this),
      onListen({ hostname, port }) {
        console.log(`Server started at http://${hostname}:${port}`);
      },
    });
  }

  // process WebSocket requests and start a client connection
  process(req: Request) {
    if (req.headers.get("upgrade") != "websocket") {
      if ((req.method === "GET" || req.method === "HEAD") &&
        new URL(req.url).pathname === "/favicon.ico") {
        // Resolve against this module so launching from server/ also works.
        return Deno.readFile(new URL("../favicon.ico", import.meta.url)).then(
          (icon) => new Response(req.method === "HEAD" ? null : icon, {
            headers: {
              "Content-Type": "image/x-icon",
              "Content-Length": String(icon.length),
              "Cache-Control": "public, max-age=86400",
            },
          }),
          () => new Response(null, { status: 404 }),
        );
      }
      return new Response(null, { status: 501 });
    }
    const { socket: ws, response } = Deno.upgradeWebSocket(req);

    // A socket joins broadcasts only after its login succeeds.
    new ServerThread(this, ws);
    return response;
  }

  // send a message to all clients with the user's information
  broadcastUser(userId: string) {
    const user = this.userManager.users.get(userId);
    if (!user) return;
    // send the user info to all connected clients
    this.clients.values().forEach((client) => client.sendUserInfo(user));
  }

  broadcastUserLogout(userId: string) {
    this.clients.values().forEach((client) => client.sendUserLogout(userId));
  }

  broadcastRoom(roomId: string) {
    const room = this.roomManager.rooms.get(roomId);
    if (!room) return;
    this.clients.values().forEach((client) => client.sendRoom(room));
  }

  broadcastJoinRoom(
    roomId: string,
    userId: string,
    slot: number,
    shipType: number,
    teamId: number,
  ) {
    this.clients.values().forEach((client) =>
      client.sendJoinRoom(roomId, userId, slot, shipType, teamId)
    );
  }

  broadcastLeaveRoom(userId: string) {
    this.clients.values().forEach((client) => client.sendLeaveRoom(userId));
  }

  broadcastRoomStatusChange(
    roomId: string,
    status: RoomStatusValue,
    countdown: number | null,
  ) {
    this.clients.values().forEach((client) =>
      client.sendRoomStatusChange(roomId, status, countdown)
    );
  }

  private roomClients(roomId: string) {
    const room = this.roomManager.rooms.get(roomId);
    if (!room) return [];
    return this.roomManager.players(room)
      .map((user) => this.clients.get(user.clientId))
      .filter((client) => client !== undefined);
  }

  broadcastTeamChange(roomId: string, slot: number, teamId: number) {
    for (const client of this.roomClients(roomId)) {
      client.sendTeamChange(slot, teamId);
    }
  }

  broadcastGameStart(roomId: string) {
    for (const client of this.roomClients(roomId)) client.sendGameStart(roomId);
  }

  broadcastPowerup(
    roomId: string,
    powerupType: number,
    fromUserId: string,
    toUserId: string,
    b2: number,
  ) {
    for (const client of this.roomClients(roomId)) {
      client.sendPowerup(powerupType, fromUserId, toUserId, b2);
    }
  }

  broadcastUserState(
    roomId: string,
    userId: string,
    slot: number,
    healthPercent: number,
    powerups: unknown[],
    shipType: number,
  ) {
    for (const client of this.roomClients(roomId)) {
      client.sendUserState(userId, slot, healthPercent, powerups, shipType);
    }
  }

  broadcastUserEvent(roomId: string, eventString: string) {
    for (const client of this.roomClients(roomId)) {
      client.sendUserEvent(eventString);
    }
  }

  broadcastUserDestroyed(
    roomId: string,
    destroyedUserId: string,
    killerSlot: number | null,
  ) {
    const room = this.roomManager.rooms.get(roomId);
    if (!room) return;
    const count = killerSlot == null ? 0 : room.kills[killerSlot];
    for (const client of this.roomClients(roomId)) {
      client.sendUserDestroyed(destroyedUserId, killerSlot, count);
    }
  }

  broadcastGameEnd(roomId: string) {
    const room = this.roomManager.rooms.get(roomId);
    if (!room) return;
    for (const client of this.roomClients(roomId)) client.sendGameEnd(room);
  }

  broadcastLobbyMessage(fromUserId: string, message: string) {
    this.clients.values().forEach((client) => {
      client.sendLobbyMessage(fromUserId, message);
    });
  }

  broadcastRoomMessage(roomId: string, fromUserId: string, message: string) {
    for (const client of this.roomClients(roomId)) {
      client.sendRoomMessage(fromUserId, message);
    }
  }

  sendPrivateMessage(fromUserId: string, toUserId: string, message: string) {
    this.clients.values().forEach((client) => {
      if (
        client.user?.userId == toUserId || client.user?.userId == fromUserId
      ) {
        client.sendPrivateMessage(fromUserId, toUserId, message);
      }
    });
  }
}

export class GameSettings {
  static socketUrl(page, address = "") {
    // HTTP clients usually run on a separate static server. HTTPS clients
    // use the site's reverse proxy, preserving any nonstandard HTTPS port.
    const secure = page.protocol === "https:";
    const fallback = secure ? `wss://${page.host}/client/` : `ws://${page.hostname || "localhost"}:6049/client/`;
    const url = new URL(address.trim() || fallback);
    if (!["ws:", "wss:"].includes(url.protocol) || (secure && url.protocol !== "wss:") ||
        url.username || url.password || url.hash) {
      throw new Error("Invalid WebSocket address");
    }
    url.pathname = url.pathname.replace(/\/{2,}/g, "/");
    return url.href;
  }
}

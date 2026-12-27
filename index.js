import { GamePanel } from "./GamePanel.js";
import { loadAssets } from "./Assets.js";

const status = document.getElementById("connection");
try {
  const degraded = await loadAssets();
  new GamePanel();
  status.textContent = "Disconnected";
  if (degraded) {
    const warning = document.createElement("div");
    warning.textContent = "Powerup artwork unavailable. Using numbered icons until reload.";
    status.after(warning);
  }
} catch {
  status.textContent = "Game initialization failed. Reload the page to retry.";
}

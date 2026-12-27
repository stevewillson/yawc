# Client backlog and Phase 9 audit

The audit covers all 33 TODO markers on main at `e3b53b4`. No new user-facing feature or wire change is part of this cleanup.

## Unfinished work

| Source | Decision and verification for future work |
| --- | --- |
| UserElement and ClientUser | Design a player popover for stats and whispers. Only guest data is available. Use a stable user ID and verify private delivery with a third observer and a disconnected target. Keep the existing private-message transport. |
| UserElement and ClientUser | Keep textual rank until a rank source, badge assets and sidebar placement are defined. Retain accessible text and test missing ranks, icons and long names. |
| PowerupSprite | Confirm whether transparent pickup artwork needs an opaque black backdrop. Compare the full sprite sheet on light and dark scenes before changing compositing. |
| ServerThread | Application-level heartbeat and timeout policy remains unspecified. Deno handles WebSocket control frames. Keep legacy noop behavior until idle, background-tab and reconnect behavior can be tested together. |

The lobby also contains inactive Instructions, Missions, Clans and Sign Up controls. Define each destination and any account requirements before enabling them.

## Resolved or obsolete markers

- PlayerPanel, UserPanel, UserListPanel and ClientUserManager concerned duplicate rows, insertion and updates. Only UserListPanel renders users. Insertion order is stable. Profile updates keep the existing row and player.
- RoomElement concerned joining, eight slots and occupancy. RoomListPanel renders both sizes and ClientRoom rejects occupied slots. The older panel and element implementations had no reachable imports.
- ClientRoom, ClientUser and GameNetLogic contained superseded constructor, state, room lookup, packet and departure examples. Current snapshots and confirmed joins assign membership. The server confirms departures. The obsolete Java room reset packet has no protocol 1.3 equivalent.
- GamePanel and LobbyPanel concerned visibility, layout and hover styling. The active panels use the hidden attribute and gameStyle.css already defines button hover styles.
- The root ExplosionSprite had broken imports. The active sprites/ExplosionSprite already plays sound when enabled. Sprite.handleCrash is an intentional extension point for wall crawlers and heat seekers.
- index.html loads both hidden sprite sheets before the window load event. WHUtil caches their elements on first access. The existing cache regression checks repeated reads.

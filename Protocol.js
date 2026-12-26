// Bump this whenever older clients can no longer play a complete round.
export const PROTOCOL_VERSION = 1.3;

export const MAX_USERNAME = 32;
export const MAX_PASSWORD = 128;
export const MAX_MESSAGE = 500;

// Bound work before parsing. All current wire messages fit in one small text frame.
/** @param {unknown} data */
export function parsePacket(data) {
  if (typeof data !== "string" || data.length > 16384) return null;
  try {
    const packet = JSON.parse(data);
    return typeof packet?.type === "string" ? packet : null;
  } catch {
    return null;
  }
}

/** @param {unknown} value */
export function messageText(value) {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length <= MAX_MESSAGE ? text : "";
}

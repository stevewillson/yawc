// The server validates the wire format without loading the drawing code.
export const SHIP_COUNT = 8;

export function isShipType(value) {
  return Number.isInteger(value) && value >= 0 && value < SHIP_COUNT;
}

// An independent callback marks each animation frame before the game runs.
// The timestamp supplied by the browser is not a unique frame identifier.
export function frameProbe(schedule) {
  let frame = 0;
  let previous = -1;
  function mark() {
    frame++;
    schedule(mark);
  }
  schedule(mark);
  return {
    calls: 0,
    duplicates: 0,
    record() {
      if (previous === frame) this.duplicates++;
      previous = frame;
      this.calls++;
    },
  };
}

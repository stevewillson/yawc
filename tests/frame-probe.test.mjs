import test from "node:test";
import assert from "node:assert/strict";
import { frameProbe } from "./frame-probe.js";

test("equal timestamps across frames do not hide two callbacks in one frame", () => {
  let next;
  const probe = frameProbe((callback) => next = callback);
  next(42);
  probe.record();
  next(42);
  probe.record();
  assert.equal(probe.duplicates, 0);
  probe.record();
  assert.equal(probe.duplicates, 1);
  assert.equal(probe.calls, 3);
});

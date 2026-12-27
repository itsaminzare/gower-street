import test from "node:test";
import assert from "node:assert/strict";
import { isDue, HOUR } from "../src/ai-schedule.js";
const now = 1000 * HOUR, base = { now, busy: 3 * HOUR, idle: 24 * HOUR, lastTry: 0, lastVisit: 0 };
test("nobody on the site: once a day", () => {
  assert.equal(isDue({ ...base, last: now - 23 * HOUR }), false);
  assert.equal(isDue({ ...base, last: now - 24 * HOUR }), true);
});
test("someone on the site: only when the last result is 3 hours old", () => {
  assert.equal(isDue({ ...base, lastVisit: now, last: now - 2 * HOUR }), false);
  assert.equal(isDue({ ...base, lastVisit: now, last: now - 3 * HOUR }), true);
});
test("a failed run waits an hour", () => {
  assert.equal(isDue({ ...base, last: 0, lastTry: now - HOUR / 2 }), false);
  assert.equal(isDue({ ...base, last: 0, lastTry: now - HOUR }), true);
});

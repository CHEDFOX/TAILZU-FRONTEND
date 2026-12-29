import { test } from "node:test";
import assert from "node:assert/strict";
import { pick } from "./last-update.mjs";

const g = (group, message, runtimeVersion = "9.0") => ({ branch: "production", group, message, runtimeVersion, platforms: "ios, android" });
const page = (...currentPage) => ({ currentPage });

test("the newest update goes, and the one before it for the same app version comes back", () => {
  const got = pick(page(g("c", "bad"), g("b", "for the older app", "8.0"), g("a", "good")));
  assert.deepEqual([got.bad.group, got.back.group], ["c", "a"]);
});
test("with none before it, phones go back to what the app came with", () => {
  assert.equal(pick(page(g("c", "first"), g("b", "for the older app", "8.0"))).back, null);
});
test("an update for an older app can be named, while it is still the one those phones are given", () => {
  assert.equal(pick(page(g("c", "new"), g("b", "for the older app", "8.0"), g("a", "x", "8.0")), "b").back.group, "a");
  assert.throws(() => pick(page(g("c", "new"), g("a", "old")), "a"), /not the newest/);
  assert.throws(() => pick(page(g("c", "new")), "zz"), /No recent update/);
});
test("undoing twice does not bring the bad one back by accident", () => {
  const list = page(g("d", '"Taken back" (1 minute ago)'), g("c", "bad"), g("a", "good"));
  assert.throws(() => pick(list), /an undo already/);
  assert.equal(pick(list, "d").back.group, "c");
});
test("nothing published", () => { assert.throws(() => pick(page()), /nothing to take back/); assert.throws(() => pick(null), /nothing to take back/); });

// node --test --experimental-strip-types src/sdui/shell/skeletonKinds.test.ts
//
// Which shape the loading vessel takes for a screen: the server's knob, then the built-in table, then the generic page.
import test from "node:test";
import assert from "node:assert";
import { skeletonKindFor } from "./skeletonKinds.ts";
import { setKnobs } from "../knobs.ts";

const withKinds = (kinds: unknown) => setKnobs({ flags: { "ui.skeleton.kinds": kinds }, labels: {} } as never);

test("defaults: the four known screens", () => {
  setKnobs({ flags: {}, labels: {} } as never);
  assert.equal(skeletonKindFor("bots.talk"), "chat");
  assert.equal(skeletonKindFor("bots.activities"), "list");
  assert.equal(skeletonKindFor("bots.wall"), "grid");
  assert.equal(skeletonKindFor("bots.you"), "page");
  assert.equal(skeletonKindFor("bots.mail.inbox"), "page", "no shape guessed from a name");
});

test("fallback: an unknown or missing screen is the generic page", () => {
  setKnobs({ flags: {}, labels: {} } as never);
  assert.equal(skeletonKindFor("bots.nothing.like.it"), "page");
  assert.equal(skeletonKindFor(undefined), "page");
  assert.equal(skeletonKindFor(""), "page");
  assert.equal(skeletonKindFor("constructor"), "page");
});

test("knob: overrides a default and shapes an unknown screen", () => {
  withKinds({ "bots.talk": "list", "bots.new.thing": "grid" });
  assert.equal(skeletonKindFor("bots.talk"), "list");
  assert.equal(skeletonKindFor("bots.new.thing"), "grid");
  assert.equal(skeletonKindFor("bots.wall"), "grid");
});

test("knob: an invalid value is ignored and the default holds", () => {
  withKinds({ "bots.talk": "carousel", "bots.wall": 3, "bots.activities": null, "bots.other": "nope" });
  assert.equal(skeletonKindFor("bots.talk"), "chat");
  assert.equal(skeletonKindFor("bots.wall"), "grid");
  assert.equal(skeletonKindFor("bots.activities"), "list");
  assert.equal(skeletonKindFor("bots.other"), "page");
  withKinds("not an object");
  assert.equal(skeletonKindFor("bots.talk"), "chat");
  setKnobs({ flags: {}, labels: {} } as never);
});

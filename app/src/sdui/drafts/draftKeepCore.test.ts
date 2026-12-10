// node --test --experimental-strip-types src/sdui/drafts/draftKeepCore.test.ts
//
// THE TYPE BOX REMEMBERS: every rule of draftKeepCore.ts driven with a fake clock, a fake server and a fake phone copy.
import test from "node:test";
import assert from "node:assert";
import {
  DraftBox, holdMsOf, isEmptyIn, keptOf, meaning, readAnswer, readHeard, readKeep, readKept, sendable, shaped, unpackRecord,
  type BoxIO, type DraftField, type Kept, type Shape,
} from "./draftKeepCore.ts";

const FROM = "run-me";
const SAVE = 1200;

type Call = { method: "GET" | "PUT"; path: string; value?: Kept; from?: string; resolve: (v: unknown) => void; reject: (e: unknown) => void };

/** A world for one box: a clock with timers, the server's calls held until answered, the phone's copy. */
function world(opts: { stored?: unknown; refuseLocal?: boolean } = {}) {
  let now = 1000;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const calls: Call[] = [];
  let stored: unknown = opts.stored;
  const io: BoxIO = {
    get: (path) => new Promise((resolve, reject) => { calls.push({ method: "GET", path, resolve, reject }); }),
    put: (path, value, from) => new Promise((resolve, reject) => { calls.push({ method: "PUT", path, value, from, resolve, reject }); }),
    readRecord: () => (stored === undefined ? undefined : JSON.parse(JSON.stringify(stored))),
    writeRecord: (p) => { if (opts.refuseLocal) return false; stored = JSON.parse(JSON.stringify(p)); return true; },
    removeRecord: () => { stored = undefined; },
    setTimer: (fn, ms) => { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimer: (h) => { timers.delete(h as number); },
    now: () => now,
    saveMs: () => SAVE,
    from: FROM,
  };
  const tick = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      let first: [number, { at: number; fn: () => void }] | null = null;
      for (const e of timers) if (e[1].at <= end && (!first || e[1].at < first[1].at)) first = e;
      if (!first) break;
      timers.delete(first[0]);
      now = first[1].at;
      first[1].fn();
      await flushed();
    }
    now = end;
  };
  return {
    io, calls, tick,
    stored: () => stored,
    setStored: (v: unknown) => { stored = v; },
    pending: (m?: "GET" | "PUT") => calls.filter((c) => !m || c.method === m),
    take: (m: "GET" | "PUT") => { const i = calls.findIndex((c) => c.method === m); assert.ok(i >= 0, `a ${m} was made`); return calls.splice(i, 1)[0]!; },
  };
}

const flushed = () => new Promise<void>((r) => setImmediate(r));

/** A field over a plain store slot; `writes` counts what the box put into it. */
function field(shape: Shape, initial: unknown = shape === "text" ? "" : undefined) {
  let value: unknown = initial;
  let box: DraftBox | null = null;
  const f: DraftField & { writes: number; type: (v: unknown) => void; value: () => unknown; bind: (b: DraftBox) => void } = {
    shape,
    writes: 0,
    read: () => value,
    // As the hook does: a write to the store is seen by the store's listener, which tells the box.
    write: (v) => { f.writes++; value = v; box?.change(v, shape); },
    type: (v) => { value = v; box?.change(v, shape); },
    value: () => value,
    bind: (b) => { box = b; },
  };
  return f;
}

function mount(w: ReturnType<typeof world>, f: ReturnType<typeof field>, path = "/v1/botsapp/drafts/talk") {
  const b = new DraftBox("talk", path, w.io);
  f.bind(b);
  const off = b.attach(f, path);
  return { b, off };
}

const draft = (text: string, more: Record<string, string> = {}) => ({ text, toId: "", toName: "", bot: "", botName: "", thingId: "", thingTitle: "", ...more });

// ---------------------------------------------------------------------------------------------------------------- shapes

test("keep: a box name and a /v1/ path, or nothing", () => {
  assert.deepStrictEqual(readKeep({ box: "talk", path: "/v1/botsapp/drafts/talk" }), { box: "talk", path: "/v1/botsapp/drafts/talk" });
  assert.strictEqual(readKeep(undefined), null);
  assert.strictEqual(readKeep({ box: "a.b", path: "/v1/x" }), null, "a box name is one plain word");
  assert.strictEqual(readKeep({ box: "talk", path: "https://evil.example/x" }), null);
  assert.strictEqual(readKeep("talk"), null);
});

test("either shape: a text field takes an object's words, a mention field takes a string as words with no chips", () => {
  assert.strictEqual(shaped("text", { text: "hi", toId: "p1" }), "hi");
  assert.deepStrictEqual(shaped("draft", "hello"), draft("hello"));
  assert.strictEqual(shaped("text", null), "");
  assert.deepStrictEqual(shaped("draft", null), draft(""));
  // The same words mean the same, whichever shape they came in.
  assert.strictEqual(meaning("text", { text: "hi" }), meaning("text", "hi"));
  assert.strictEqual(meaning("draft", "hi "), meaning("draft", draft("hi")), "a mention field trims its words");
  assert.ok(isEmptyIn("draft", draft("", { toId: "p1", toName: "Ann" })), "chips with no words are an empty box, as the server keeps them");
  assert.strictEqual(keptOf("draft", draft("  ")), null);
  assert.strictEqual(keptOf("text", ""), null);
});

test("what the server keeps, and what it would refuse", () => {
  assert.strictEqual(readKept(""), null);
  assert.strictEqual(readKept({ text: "" }), null, "an object with no words is empty");
  assert.strictEqual(readKept(5), undefined);
  assert.ok(sendable("x".repeat(4000)));
  assert.ok(!sendable("x".repeat(4001)), "longer than the server takes: not sent");
  const many: Record<string, string> = { text: "x" };
  for (let i = 0; i < 12; i++) many[`k${i}`] = "v";
  assert.ok(!sendable(many), "more than 12 keys");
  assert.ok(!sendable({ text: "é".repeat(3100) }), "more than 6000 bytes");
  assert.deepStrictEqual(readAnswer({ value: "hi", at: 5 }), { value: "hi", at: 5 });
  assert.strictEqual(readAnswer({ value: "hi" }), null);
  assert.deepStrictEqual(readHeard({ from: "x", at: 3 }), { from: "x", at: 3 });
  assert.strictEqual(readHeard({ from: "x" }), null);
  assert.strictEqual(unpackRecord("junk"), null);
});

// ---------------------------------------------------------------------------------------------------------------- mount

test("mount with nothing: no words go in, the server is asked, and its words are taken", async () => {
  const w = world();
  const f = field("text");
  mount(w, f);
  assert.strictEqual(f.writes, 0);
  const g = w.take("GET");
  assert.strictEqual(g.path, "/v1/botsapp/drafts/talk");
  g.resolve({ value: "from the laptop", at: 50 });
  await flushed();
  assert.strictEqual(f.value(), "from the laptop");
  assert.deepStrictEqual(w.stored(), { v: "from the laptop", at: 50, d: false });
  assert.strictEqual(w.pending("PUT").length, 0, "taking the server's words does not send them back");
});

test("mount with a kept record: its words are there before the first frame, then the server is asked", async () => {
  const w = world({ stored: { v: "half a thought", at: 40, d: false } });
  const b = new DraftBox("talk", "/v1/p", w.io);
  assert.strictEqual(b.seedFor("text", ""), "half a thought");
  assert.strictEqual(b.seedFor("text", "other words"), undefined, "never over words already in the box");
  assert.deepStrictEqual(b.seedFor("draft", undefined), draft("half a thought"));
  const f = field("text", "half a thought"); // seeded
  f.bind(b);
  b.attach(f);
  assert.strictEqual(f.writes, 0);
  assert.strictEqual(w.pending("GET").length, 1);
  assert.strictEqual(w.pending("PUT").length, 0);
});

test("mount without the first-frame seed: attach writes the record in", () => {
  const w = world({ stored: { v: "kept", at: 40, d: false } });
  const f = field("draft");
  mount(w, f);
  assert.deepStrictEqual(f.value(), draft("kept"));
  assert.strictEqual(w.pending("PUT").length, 0, "the seed is not an edit");
});

test("mount with a dirty record: it is pushed, and the server is not asked", async () => {
  const w = world({ stored: { v: "never sent", at: 40, d: true } });
  const f = field("text");
  mount(w, f);
  assert.strictEqual(f.value(), "never sent");
  assert.strictEqual(w.pending("GET").length, 0);
  const p = w.take("PUT");
  assert.strictEqual(p.value, "never sent");
  assert.strictEqual(p.from, FROM);
  p.resolve({ at: 60 });
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: "never sent", at: 60, d: false });
});

test("mount with words the screen started the box with: a fresh edit, kept and sent, never replaced", async () => {
  const w = world({ stored: { v: "old", at: 40, d: false } });
  const f = field("text", "from a param");
  mount(w, f);
  assert.strictEqual(f.value(), "from a param");
  assert.deepStrictEqual(w.stored(), { v: "from a param", at: 40, d: true });
  await w.tick(SAVE);
  assert.strictEqual(w.take("PUT").value, "from a param");
});

test("server newer than a clean record: taken; older or the same: nothing", async () => {
  const w = world({ stored: { v: "mine", at: 40, d: false } });
  const f = field("text", "mine");
  mount(w, f);
  w.take("GET").resolve({ value: "older", at: 30 });
  await flushed();
  assert.strictEqual(f.value(), "mine");
  const w2 = world({ stored: { v: "mine", at: 40, d: false } });
  const f2 = field("text", "mine");
  mount(w2, f2);
  w2.take("GET").resolve({ value: "newer", at: 41 });
  await flushed();
  assert.strictEqual(f2.value(), "newer");
  assert.deepStrictEqual(w2.stored(), { v: "newer", at: 41, d: false });
});

test("the server says empty (null) and is newer: the box empties", async () => {
  const w = world({ stored: { v: "mine", at: 40, d: false } });
  const f = field("draft", draft("mine"));
  mount(w, f);
  w.take("GET").resolve({ value: null, at: 70 });
  await flushed();
  assert.deepStrictEqual(f.value(), draft(""));
  assert.strictEqual(w.pending("PUT").length, 0);
});

test("a GET that fails changes nothing", async () => {
  const w = world({ stored: { v: "mine", at: 40, d: false } });
  const f = field("text", "mine");
  mount(w, f);
  w.take("GET").reject(new Error("offline"));
  await flushed();
  assert.strictEqual(f.value(), "mine");
  assert.deepStrictEqual(w.stored(), { v: "mine", at: 40, d: false });
});

// ---------------------------------------------------------------------------------------------------------------- typing

test("typing: kept at once, one PUT after the quiet time, each change restarting it", async () => {
  const w = world();
  const f = field("text");
  mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("h");
  assert.deepStrictEqual(w.stored(), { v: "h", at: 0, d: true }, "the phone's copy is what survives a kill");
  await w.tick(800);
  f.type("he");
  await w.tick(800);
  f.type("hey");
  await w.tick(SAVE - 1);
  assert.strictEqual(w.pending("PUT").length, 0);
  await w.tick(1);
  const p = w.take("PUT");
  assert.strictEqual(p.value, "hey");
  assert.strictEqual(w.pending("PUT").length, 0);
  p.resolve({ at: 90 });
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: "hey", at: 90, d: false });
});

test("a mention field keeps its whole draft; a chip alone is an empty box", async () => {
  const w = world();
  const f = field("draft");
  mount(w, f);
  f.type(draft("", { toId: "p1", toName: "Ann" }));
  assert.deepStrictEqual(w.stored() ?? null, null, "nothing to keep yet");
  f.type(draft("lunch?", { toId: "p1", toName: "Ann" }));
  await w.tick(SAVE);
  assert.deepStrictEqual(w.take("PUT").value, draft("lunch?", { toId: "p1", toName: "Ann" }));
});

test("emptying sends at once, with no wait", async () => {
  const w = world({ stored: { v: "sent words", at: 40, d: false } });
  const f = field("text", "sent words");
  mount(w, f);
  w.take("GET").resolve({ value: "sent words", at: 40 });
  await flushed();
  f.type("");
  const p = w.take("PUT");
  assert.strictEqual(p.value, null);
  p.resolve({ at: 99 });
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: null, at: 99, d: false });
});

test("sent(): the box is empty to the server and the phone even before the screen clears it", async () => {
  const w = world({ stored: { v: "hello", at: 40, d: false } });
  const f = field("text", "hello");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: "hello", at: 40 });
  await flushed();
  b.sent();
  assert.strictEqual(w.take("PUT").value, null);
  assert.deepStrictEqual(w.stored(), { v: null, at: 40, d: true });
  f.type(""); // the screen clears it: nothing more
  assert.strictEqual(w.pending("PUT").length, 0);
  // A new Store with an empty box: nothing comes back.
  const b2 = new DraftBox("talk", "/v1/p", w.io);
  assert.strictEqual(b2.seedFor("text", ""), undefined);
});

test("a PUT answered after more typing: still dirty, and the next PUT is already scheduled", async () => {
  const w = world();
  const f = field("text");
  mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("one");
  await w.tick(SAVE);
  const p1 = w.take("PUT");
  f.type("one two");
  p1.resolve({ at: 10 });
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: "one two", at: 10, d: true });
  await w.tick(SAVE);
  const p2 = w.take("PUT");
  assert.strictEqual(p2.value, "one two");
  p2.resolve({ at: 11 });
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: "one two", at: 11, d: false });
});

test("a change while a PUT is on its way waits for it, then goes (never two at once)", async () => {
  const w = world();
  const f = field("text");
  mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("abc");
  await w.tick(SAVE);
  const p1 = w.take("PUT");
  f.type(""); // emptied while the first is out
  assert.strictEqual(w.pending("PUT").length, 0);
  p1.resolve({ at: 5 });
  await flushed();
  const p2 = w.take("PUT");
  assert.strictEqual(p2.value, null);
});

test("a failed PUT stays dirty and goes again at the next change, mount and return to the front", async () => {
  const w = world();
  const f = field("text");
  const { b, off } = mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("x");
  await w.tick(SAVE);
  w.take("PUT").reject(new Error("offline"));
  await flushed();
  assert.deepStrictEqual(w.stored(), { v: "x", at: 0, d: true });
  b.resume();
  w.take("PUT").reject(Object.assign(new Error("503"), { status: 503 }));
  await flushed();
  f.type("xy");
  await w.tick(SAVE);
  w.take("PUT").reject(new Error("offline"));
  await flushed();
  off();
  w.take("PUT").reject(new Error("offline")); // the field going away tries too
  await flushed();
  const f2 = field("text");
  mount(w, f2); // the next mount pushes
  assert.strictEqual(f2.value(), "xy");
  assert.strictEqual(w.take("PUT").value, "xy");
  assert.strictEqual(w.pending("GET").length, 0);
});

test("a 400 is not tried again with the same value, only with a new one", async () => {
  const w = world();
  const f = field("text");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("bad");
  await w.tick(SAVE);
  w.take("PUT").reject(Object.assign(new Error("400"), { status: 400 }));
  await flushed();
  b.resume();
  b.background();
  assert.strictEqual(w.pending("PUT").length, 0);
  f.type("good");
  await w.tick(SAVE);
  assert.strictEqual(w.take("PUT").value, "good");
});

test("words longer than the server takes: kept on the phone, never sent, never cut", async () => {
  const w = world();
  const f = field("text");
  mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  const long = "x".repeat(4001);
  f.type(long);
  await w.tick(SAVE);
  assert.strictEqual(w.pending("PUT").length, 0);
  assert.strictEqual(f.value(), long);
  assert.strictEqual((w.stored() as { v: string }).v, long);
});

test("a value the phone refuses to keep: not kept, no older copy left behind, nothing throws", async () => {
  const w = world({ stored: { v: "older", at: 3, d: false }, refuseLocal: true });
  const f = field("text", "older");
  mount(w, f);
  f.type("newer");
  assert.strictEqual(w.stored(), undefined);
  await w.tick(SAVE);
  assert.strictEqual(w.take("PUT").value, "newer");
});

// ---------------------------------------------------------------------------------------------------------------- going away

test("the field going away or the app going to the back: what is waiting goes now", async () => {
  const w = world();
  const f = field("text");
  const { b, off } = mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("quick");
  b.background();
  const p = w.take("PUT");
  assert.strictEqual(p.value, "quick");
  p.resolve({ at: 5 });
  await w.tick(SAVE * 2);
  assert.strictEqual(w.pending("PUT").length, 0, "the timer went with it");
  f.type("quicker");
  off();
  assert.strictEqual(w.take("PUT").value, "quicker");
});

test("back to the front: dirty pushes; clean asks and takes what is newer", async () => {
  const w = world({ stored: { v: "a", at: 10, d: false } });
  const f = field("text", "a");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: "a", at: 10 });
  await flushed();
  b.resume();
  w.take("GET").resolve({ value: "b", at: 12 });
  await flushed();
  assert.strictEqual(f.value(), "b");
});

// ---------------------------------------------------------------------------------------------------------------- live

test("our own live echo is ignored", async () => {
  const w = world({ stored: { v: "a", at: 10, d: false } });
  const f = field("text", "a");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: "a", at: 10 });
  await flushed();
  b.heard(FROM, 99);
  assert.strictEqual(w.pending().length, 0);
});

test("someone else's live event: asked again only when clean and newer", async () => {
  const w = world({ stored: { v: "a", at: 10, d: false } });
  const f = field("text", "a");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: "a", at: 10 });
  await flushed();
  b.heard("laptop", 10);
  assert.strictEqual(w.pending().length, 0, "not newer");
  b.heard("laptop", 11);
  w.take("GET").resolve({ value: "from the laptop", at: 11 });
  await flushed();
  assert.strictEqual(f.value(), "from the laptop");
  assert.strictEqual(w.pending("PUT").length, 0, "taken without an echo");
  f.type("from the laptop, then me");
  b.heard("laptop", 20);
  assert.strictEqual(w.pending("GET").length, 0, "dirty: not asked");
});

test("a live event with no field on show does nothing", async () => {
  const w = world({ stored: { v: "a", at: 10, d: false } });
  const f = field("text", "a");
  const { b, off } = mount(w, f);
  w.take("GET").resolve({ value: "a", at: 10 });
  await flushed();
  off();
  b.heard("laptop", 50);
  assert.strictEqual(w.pending().length, 0);
});

test("an answer from elsewhere waits while the person has only just stopped typing", async () => {
  const w = world();
  const f = field("text");
  const { b } = mount(w, f);
  w.take("GET").resolve({ value: null, at: 0 });
  await flushed();
  f.type("mine");
  await w.tick(SAVE);
  w.take("PUT").resolve({ at: 10 });
  await flushed();
  b.heard("laptop", 11);
  w.take("GET").resolve({ value: "theirs", at: 11 });
  await flushed();
  assert.strictEqual(f.value(), "mine", "not under their fingers");
  await w.tick(holdMsOf(SAVE));
  w.take("GET").resolve({ value: "theirs", at: 11 });
  await flushed();
  assert.strictEqual(f.value(), "theirs");
});

// ---------------------------------------------------------------------------------------------------------------- stale answers

test("a GET answered after a local change is not taken, even once the change is acknowledged", async () => {
  const w = world({ stored: { v: "words", at: 10, d: false } });
  const f = field("text", "words");
  mount(w, f);
  const g = w.take("GET"); // in flight
  f.type(""); // the box is emptied (sent)
  w.take("PUT").resolve({ at: 20 });
  await flushed();
  g.resolve({ value: "words", at: 15 });
  await flushed();
  assert.strictEqual(f.value(), "");
  assert.deepStrictEqual(w.stored(), { v: null, at: 20, d: false });
  // Even an answer stamped newer than the empty write, if it was asked before the change.
  const w2 = world({ stored: { v: "words", at: 10, d: false } });
  const f2 = field("text", "words");
  mount(w2, f2);
  const g2 = w2.take("GET");
  f2.type("");
  w2.take("PUT").resolve({ at: 20 });
  await flushed();
  g2.resolve({ value: "words", at: 25 });
  await flushed();
  assert.strictEqual(f2.value(), "");
});

// ---------------------------------------------------------------------------------------------------------------- two fields, reload

test("two fields on one box do not fight: an adopt reaches both, nothing loops", async () => {
  const w = world({ stored: { v: "a", at: 10, d: false } });
  const b = new DraftBox("talk", "/v1/p", w.io);
  const t = field("text", "a"), d = field("draft", draft("a"));
  t.bind(b); d.bind(b);
  b.attach(t); b.attach(d);
  for (const g of w.pending("GET")) g.resolve({ value: { ...draft("both"), toId: "p1", toName: "Ann" }, at: 30 });
  w.calls.length = 0;
  await flushed();
  assert.strictEqual(t.value(), "both");
  assert.deepStrictEqual(d.value(), draft("both", { toId: "p1", toName: "Ann" }));
  assert.strictEqual(w.pending().length, 0, "no PUT, no further GET");
});

test("reload: another account's copy replaces ours, and what was on its way is dropped", async () => {
  const w = world({ stored: { v: "first person's", at: 10, d: false } });
  const f = field("text", "first person's");
  const { b } = mount(w, f);
  const g = w.take("GET");
  w.setStored(undefined); // signed out: everything cleared
  b.reload();
  assert.strictEqual(f.value(), "");
  g.resolve({ value: "first person's newer", at: 50 });
  await flushed();
  assert.strictEqual(f.value(), "", "an answer for the last account is never taken");
  b.reload(); // the same copy: nothing
  assert.strictEqual(w.pending("GET").length, 1, "asked once again, after the first reload");
});

// ---------------------------------------------------------------------------------------------------------------- wiring

test("wiring: DraftKeep is declared once and never filtered; a draft: topic is answered before anything can reload", async () => {
  const { readFileSync } = await import("node:fs");
  const { CORE_COMPONENTS } = await import("../registry.ts");
  assert.equal((CORE_COMPONENTS as readonly string[]).filter((c) => c === "DraftKeep").length, 1);
  const caps = readFileSync(new URL("../client/capabilities.ts", import.meta.url), "utf8");
  assert.doesNotMatch(caps, /n !== "DraftKeep"/, "said by every bundle that has it");
  const live = readFileSync(new URL("../live/live.ts", import.meta.url), "utf8");
  const at = live.indexOf("if (draftEvent(topic, m.data)) return;");
  assert.ok(at > 0 && at < live.indexOf("if (hears(listening(), topic)) scheduler.poke();"), "a draft event never pokes a reload");
  for (const f of ["../components/TextField.tsx", "../components/MentionField.tsx"]) {
    assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /useDraftKeep\(store, /, `${f} keeps its box`);
  }
});

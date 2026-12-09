/**
 * THE TYPE BOX REMEMBERS (capability DraftKeep), the phone's side. The rules are draftKeepCore.ts's; this is everything they
 * touch: the phone's own copy, the GET and the PUT, the timers, the app going to the back and coming to the front, and the
 * live event that says another device wrote.
 *
 *   TextField:    const keeper = useDraftKeep(store, node.bind.value, props.keep, "text")
 *   MentionField: const keeper = useDraftKeep(store, draftPath, props.keep, "draft")
 *   live.ts:      onEvent: if (draftEvent(topic, m.data)) return;
 *
 * A field with no `keep` (every field the server has not marked, and every field on a server from before this) gets a hook
 * that does nothing at all. Knobs: draft.enabled (true; off, the hook does nothing), draft.saveMs (1200).
 *
 * THE PHONE'S COPY is local.ts, at `draftKeep.<box>`: it already belongs to the account that is signed in (one namespace
 * each), is wiped at every sign-out, and reads synchronously, so the words can be in the box before its first frame. A
 * copy too big for it (8 KB a value) is simply not kept on the phone. When the copy changes under us (sign-out, another
 * account, the copy loaded from disk late on a binary without MMKV), local.ts says so with an empty path, and every box
 * reads its record again (DraftBox.reload).
 *
 * THE CALLS go straight to fetch with the app's own headers (client/http.ts commonHeaders), not through callEndpoint: that
 * one throws away every kept answer on any write, and a save on every pause in typing must disturb nothing. The path is
 * held to /v1/ the same way (security.ts isBackendPath). Nothing here ever throws to the field, never waits more than
 * KEEP_WAIT_MS, and never logs a word of a draft.
 */
import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { getBaseUrl } from "../../storage";
import { isBackendPath } from "../../security";
import { commonHeaders } from "../client/http";
import { bool, num } from "../knobs";
import { getLocal, removeLocal, setLocal, subscribeLocal } from "../local";
import type { Store } from "../state";
import { DraftBox, KEEP_WAIT_MS, readHeard, readKeep, type BoxIO, type DraftField, type Kept, type Shape } from "./draftKeepCore";

/** This app run's own id: the live event of our own write carries it back, and is ignored. Never stored, never the device. */
const RUN = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** One box per box name for the whole run, so a field remounted by a new Store comes back to what it left. */
const boxes = new Map<string, DraftBox>();

/** A call that answered with an error status (a 400 is the server refusing this value). */
type KeepError = Error & { status?: number };

async function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, reject) => { t = setTimeout(() => reject(new Error("draft keep: timed out")), ms); })]);
  } finally { if (t) clearTimeout(t); }
}

/** One JSON call to the backend, with the app's headers, and nothing else touched (no cache cleared, no screen fetched). */
async function call(method: "GET" | "PUT", path: string, body?: unknown): Promise<unknown> {
  if (!isBackendPath(path)) throw new Error("draft keep: refusing path");
  const base = await getBaseUrl();
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const headers = { ...(payload !== undefined ? { "Content-Type": "application/json" } : {}), ...(await commonHeaders()) };
  const res = await within(fetch(`${base}${path}`, { method, headers, body: payload }), KEEP_WAIT_MS);
  if (!res.ok) {
    const e: KeepError = new Error(`draft keep: ${method} ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return res.json().catch(() => null);
}

function ioFor(box: string): BoxIO {
  const at = `draftKeep.${box}`;
  return {
    get: (path) => call("GET", path),
    put: (path, value: Kept, from) => call("PUT", path, { value, from }),
    readRecord: () => getLocal(at),
    writeRecord: (packed) => setLocal(at, packed).ok,
    removeRecord: () => { removeLocal(at); },
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    saveMs: () => Math.min(60_000, Math.max(0, num("draft.saveMs", 1200))),
    from: RUN,
  };
}

let watching = false;
/** Once, the first time a box is made: the phone's copy changing under us, and the app going to the back and coming back. */
function watch(): void {
  if (watching) return;
  watching = true;
  try {
    subscribeLocal((path) => { if (path === "") for (const b of boxes.values()) b.reload(); });
  } catch { /* no local store: the boxes keep what they have */ }
  try {
    let wasAway = false;
    AppState.addEventListener("change", (st: AppStateStatus) => {
      // "inactive" comes first on the iPhone, and may be all the time JavaScript gets: what is waiting goes then.
      if (st === "background" || st === "inactive") {
        if (st === "background") wasAway = true;
        for (const b of boxes.values()) b.background();
      } else if (st === "active" && wasAway) {
        wasAway = false;
        for (const b of boxes.values()) b.resume();
      }
    });
  } catch { /* no AppState here */ }
}

function boxFor(box: string, path: string): DraftBox {
  let b = boxes.get(box);
  if (!b) {
    b = new DraftBox(box, path, ioFor(box));
    boxes.set(box, b);
    watch();
  }
  return b;
}

/**
 * A live event for a box (`draft:<box>`, data { from, at }): told to its box, and never a reason to fetch a screen again.
 * True for every draft topic, whether or not a box here listens.
 */
export function draftEvent(topic: string, data: unknown): boolean {
  if (typeof topic !== "string" || !topic.startsWith("draft:")) return false;
  const heard = readHeard(data);
  const b = boxes.get(topic.slice("draft:".length));
  if (heard && b) { try { b.heard(heard.from, heard.at); } catch { /* never the socket's problem */ } }
  return true;
}

export interface Keeper {
  /** True when this field remembers (it has `keep`, a path, and draft.enabled is on). */
  on: boolean;
  /** The field's own send: the box is empty to the server and the phone from now, whatever the screen does next. */
  sent: () => void;
}

/**
 * The hook a type box calls, always (it is a no-op without `keep`). `path` is where its words are in the screen's store:
 * a string for "text", a MentionDraft for "draft".
 *
 * While drawing for the first time with a Store it puts the kept words in place silently (Store.seed), so the box never
 * flashes empty; once the screen has mounted it says so with a real write, so anything else that reads the words (a send
 * button) hears it. Keyed on the box name and its path, never on the `keep` object, which is new on every render.
 */
export function useDraftKeep(store: Store, path: string | undefined, keepProp: unknown, shape: Shape): Keeper {
  const keep = readKeep(keepProp);
  const on = !!keep && typeof path === "string" && path !== "" && bool("draft.enabled", true);
  const box = on ? keep!.box : "";
  const at = on ? keep!.path : "";
  const p = on ? (path as string) : "";

  const seededFor = useRef<{ store: Store; key: string } | null>(null);
  const seeded = useRef(false);
  const key = `${box}\u0000${p}\u0000${shape}`;
  const was = seededFor.current;
  if (on && (!was || was.store !== store || was.key !== key)) {
    seededFor.current = { store, key };
    seeded.current = false;
    try {
      const v = boxFor(box, at).seedFor(shape, store.get(p));
      if (v !== undefined) { store.seed(p, v); seeded.current = true; }
    } catch { /* the box starts as it would have */ }
  }

  useEffect(() => {
    if (!on) return;
    const b = boxFor(box, at);
    let last = store.get(p);
    const unsub = store.subscribe(() => {
      const now = store.get(p);
      if (now === last) return;
      last = now;
      try { b.change(now, shape); } catch { /* never the field's problem */ }
    });
    const field: DraftField = { shape, read: () => store.get(p), write: (v) => store.set(p, v) };
    let off: () => void = () => {};
    try { off = b.attach(field, at); } catch { /* nothing attached */ }
    // After every effect of this commit has run, so the nodes that read the words are listening when they hear it.
    let live = true;
    if (seeded.current) {
      seeded.current = false;
      void Promise.resolve().then(() => { if (live) store.set(p, store.get(p)); });
    }
    return () => { live = false; unsub(); try { off(); } catch { /* gone either way */ } };
  }, [on, box, at, p, store, shape]);

  return {
    on,
    sent: () => { if (on) { try { boxes.get(box)?.sent(); } catch { /* the send goes on */ } } },
  };
}

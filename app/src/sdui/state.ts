/**
 * Per-screen state store. Holds the screen's `state` object, supports dot-path
 * get/set, and notifies subscribers so bound Nodes re-render.
 */
import { useEffect, useRef, useState } from "react";
import { pathsTouch } from "./kernel/paths.ts";

export function getPath(obj: any, path: string): any {
  // An empty path means "no binding" — return undefined, NOT the whole state
  // object. Components read `store.get(node.bind?.x ?? "")`; when the bind is
  // omitted the old `return obj` handed back the truthy root, so BottomSheets/
  // ActionSheets rendered permanently OPEN, Switches read ON, and Sliders/
  // SearchFields got the object (NaN / "[object Object]"). undefined lets each
  // component's `?? default` fall through correctly.
  //
  // AND A PATH IS A STRING. `bind` by expression (SPEC 2.2) put an object here — `path.split` threw a
  // TypeError, the node went, and it was reported as the component's fault. The renderer resolves those itself
  // now; this is the floor under it, because a path is data and data is whatever the server sent.
  if (!path || typeof path !== "string") return undefined;
  return path.split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function setPath(obj: any, path: string, value: any): void {
  const keys = path.split(".");
  // A path is data (a screen's, a link's); "__proto__.x" must not reach every
  // object in the app.
  if (keys.some((k) => k === "__proto__" || k === "constructor" || k === "prototype")) return;
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (typeof cur[k] !== "object" || cur[k] == null) cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
}

export class Store {
  private data: Record<string, any>;
  private listeners = new Set<(path: string) => void>();
  version = 0;
  /** The path of the last write, for the nodes that only re-render when something they read changes (SPEC 2.2). */
  lastPath = "";

  constructor(initial: Record<string, any> = {}) {
    this.data = JSON.parse(JSON.stringify(initial));
  }

  get(path: string): any {
    return getPath(this.data, path);
  }

  set(path: string, value: any): void {
    setPath(this.data, path, value);
    this.emit(path);
  }

  /**
   * Write WITHOUT telling anyone, for a field putting its kept words in place while it draws for the first time
   * (drafts/draftKeep.ts): a write that told the listeners there would set other nodes' state in the middle of a render.
   * The caller says it properly with set() once the screen has mounted.
   */
  seed(path: string, value: any): void {
    setPath(this.data, path, value);
  }

  toggle(path: string): void {
    this.set(path, !this.get(path));
  }

  snapshot(): Record<string, any> {
    return this.data;
  }

  /** Every write tells its listeners WHICH path moved; a listener that does not care may ignore it. */
  subscribe(fn: (path: string) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(path = ""): void {
    this.version++;
    this.lastPath = path;
    this.listeners.forEach((fn) => fn(path));
  }
}

/**
 * RE-RENDER ONLY WHEN SOMETHING THIS NODE READS CHANGES (pure/SPEC.md 2.2, "Dependency tracking").
 *
 * `deps` null keeps exactly today's behaviour: every write re-renders, which is what every node written before
 * the kernel expects (`MentionField`, `VoiceButton` and `BotStage` read the store directly, so nothing of theirs
 * may become quieter). A node that uses `$`, `$t` or rules passes the paths its expressions read — as the kernel
 * spells them, `state.…` — and a write anywhere else costs it nothing.
 *
 * One hook either way, so a node that gains or loses an expression between renders cannot change the hook order.
 */
export function useStoreWatch(store: Store, deps: readonly string[] | null): number {
  const [, force] = useState(0);
  const depsRef = useRef(deps);
  depsRef.current = deps;
  useEffect(
    () => store.subscribe((path: string) => {
      const d = depsRef.current;
      if (d) {
        const changed = path ? `state.${path}` : "state";
        let touched = false;
        for (const dep of d) if (pathsTouch(dep, changed)) { touched = true; break; }
        if (!touched) return;
      }
      force((n) => n + 1);
    }),
    [store],
  );
  return store.version;
}

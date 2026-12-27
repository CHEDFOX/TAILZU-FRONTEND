import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { RenderNode } from "../Renderer";
import { ScreenTree } from "../blocks/ScreenTree";
import { Store } from "../state";
import { keptStore, liveShowing } from "../live/live";
import { PullBotContext } from "../bots/PullBot";
import { useSoundsState } from "../../media/sounds";
import type { Ctx, NavApi } from "../actions";
import { leaveMedia } from "../../media/media";
import { leaveVoice, voiceOn } from "../voice/voiceLive";
import { startWake } from "../../media/wake";
import { runAction } from "../actions";
import { leaveSpeech } from "../voice/speech";
import { screenLeft, screenShown } from "../goneScreens";
// The live call's rules file, never the call itself: its client is native and is not in an older binary (callRealtime.ts).
import { leaveCall } from "../voice/callRealtimeCore";
import { endCall as endRoomCall } from "../call";
import type { ScreenResponse } from "../types";
import { num } from "../knobs";
import { deviceTurnedOff, giveScreenBack, noteScreen, screenOff } from "../safety";
import { ScreenOffCard } from "./ScreenOffCard";
import { useOfflineState } from "../offline/offline";
import { refreshDeviceSignals } from "../../device/signals";

/** Builds the per-screen Store + Ctx and renders the node tree. */
export function ScreenHost({
  screen,
  screenKey,
  nav,
  flags,
  labels,
  toast,
}: {
  screen: ScreenResponse;
  /** The shell's key for this mount (SduiApp `shownKey`): what a screen remembers itself by. */
  screenKey?: string;
  nav: NavApi;
  flags: Record<string, any>;
  labels: Record<string, string>;
  toast: (m: string, tone?: string) => void;
}) {
  // Bumped when the person asks for a held-back screen back, so this renders again and asks the floor afresh.
  const [, tried] = useState(0);
  // A quiet live reload of the same screen keeps its Store (live.ts); a screen arriving afresh gets a new one.
  const store = useMemo(() => keptStore(screen) ?? new Store(screen.state ?? {}), [screen]);
  useEffect(() => liveShowing(screen, store), [screen, store]);
  // Leaving a screen ends a live call on it — the microphone, the connection and the audio session let go at once
  // (callRealtimeCore.ts) — stops its sound, throws away its recording and stops its upload (media.ts), ends its voice session
  // (voiceLive.ts) and stops the words its call was saying (speech.ts). A quiet live reload keeps the Store, and so the session:
  // a voice chat, and a call, live through the feed updating.
  // Leaving the screen lets go of everything it was holding — including one of our own calls, whose microphone must never be left
  // open behind a screen nobody is looking at (TAILZU-BACKEND/docs/rooms.md).
  useEffect(() => () => { leaveCall(store); endRoomCall(); leaveMedia(store); leaveVoice(store); leaveSpeech(store); }, [store]);
  // And whatever it still had on its way finds it gone (goneScreens.ts): an answer that comes later neither speaks nor listens. A
  // layout effect, so a kept Store shown again is back before the onAppear of anything on it runs.
  useLayoutEffect(() => { screenShown(store); return () => screenLeft(store); }, [store]);
  // Memoised, because it is the identity every RenderNode in the tree reads.
  // Rebuilt each render, it made a single parent re-render — a toast, a
  // foreground bootstrap, a loading flag — walk and re-render the WHOLE screen,
  // which on a tree with Skia canvases and video in it is the difference
  // between a frame and several.
  const ctx: Ctx = useMemo(
    () => ({ store, actions: screen.actions ?? {}, flags, labels, nav, toast, screenId: screen.screenId, screenKey }),
    [store, screen.actions, flags, labels, nav, toast, screen.screenId, screenKey],
  );
  // KEEP AWAKE (KEEP_AWAKE_CAPABILITY): while this screen says `keepAwake` (a meeting being recorded), the phone does not lock.
  useEffect(() => {
    if (screen.keepAwake !== true) return undefined;
    const tag = `screen-${screen.screenId}`;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const k = require("expo-keep-awake") as { activateKeepAwakeAsync?(t: string): Promise<void>; deactivateKeepAwake?(t: string): void };
      void k.activateKeepAwakeAsync?.(tag)?.catch(() => {});
      return () => { try { k.deactivateKeepAwake?.(tag); } catch { /* gone */ } };
    } catch { return undefined; }
  }, [screen.keepAwake, screen.screenId]);
  // "HEY XO" (media/wake.ts): while this screen says `wake`, the phone listens for the wake phrase; leaving the screen stops it. A quiet
  // reload with the same `wake` keeps it going (the key is the spec's words, not the object).
  const wakeKey = screen.wake ? JSON.stringify(screen.wake) : "";
  const ctxNow = useRef(ctx);
  ctxNow.current = ctx;
  useEffect(() => {
    if (!screen.wake) return undefined;
    return startWake(screen.wake, {
      owner: store,
      set: (path, value) => store.set(path, value),
      run: (r) => runAction(r, ctxNow.current),
      voiceOn: () => voiceOn(store),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeKey, store]);
  // `online`, `outbox` and `outboxWaiting` in the screen's state (offline.tsx).
  useOfflineState(store);
  // `soundsOn` in the screen's state: the Sounds switch shows what this phone has (sounds.ts).
  useSoundsState(store);

  // Inject live device signals into screen state so the BACKEND can gate on them
  // declaratively (e.g. only show the "continue" button when the keyboard has
  // Full Access): $state.keyboardReady / $state.keyboardEnabled / $state.micGranted.
  // No bridge (Expo Go) → report ready so nothing is ever blocked in development.
  // Polls while not-yet-ready and re-checks when the app returns from Settings.
  //
  // THE RE-CHECK IS THE POINT, and it is why a permission belongs here rather
  // than in a one-shot action on the screen that cares. Every one of these
  // answers changes in SETTINGS — somewhere else, while the app is in the
  // background — so a screen that reads it once on mount is reading it at the
  // only moment it is guaranteed not to have changed yet. Coming back is when
  // the answer is new, and coming back is not a mount.
  useEffect(() => {
    let stop = false;
    let disposed = false;
    // `iv` MUST be declared before sync() runs: the first synchronous sync()
    // call below can hit `clearInterval(iv)` (when the keyboard already has
    // Full Access), and a `const iv` declared afterward would be in its
    // temporal dead zone → ReferenceError under Hermes, crashing the app on
    // mount for exactly the users who completed keyboard setup.
    let iv: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      void (async () => {
        const d = await refreshDeviceSignals();
        if (disposed) return;
        // PERMISSIVE HERE, on purpose. These gate BUTTONS, so a missing native
        // bridge has to read as ready or development blocks on a module that
        // is not there. The bootstrap capabilities read the same facts the
        // other way — see device/signals — because there they decide whether a
        // setup step is shown at all, and skipping a needed one is the costly
        // mistake. Same readings, opposite safe defaults, deliberately.
        store.set("keyboardEnabled", d.keyboard ? d.keyboard.enabled : true);
        store.set("keyboardReady", d.keyboard ? d.keyboard.fullAccess : true);
        store.set("micGranted", d.micGranted);
        if (d.keyboard?.fullAccess) { stop = true; if (iv) clearInterval(iv); }
      })();
    };
    sync();
    iv = setInterval(() => { if (!stop) sync(); }, num("device.signalsPollMs", 1500));
    const subAS = AppState.addEventListener("change", (st) => { if (st === "active") sync(); });
    return () => { disposed = true; if (iv) clearInterval(iv); subAS.remove(); };
  }, [store]);

  // A screen is a full `root` tree; one without draws nothing.
  if (!screen.root) return null;

  // THE CRASH-LOOP BREADCRUMB (safety.ts). Written here, in the render, BEFORE the tree below it draws — an effect
  // would run after the screen that is about to take the launch down has already tried to. Synchronous, and a no-op
  // once this screen is the one already noted, so it costs a string compare per render.
  noteScreen(screen.screenId);
  // A screen the server switched off, or one two crashed launches put on this device's own off list, draws its
  // root's `fallback`. With none it draws a card, never a blank page: for the screen the app opens on that would be the
  // whole app gone. The card offers Try again when it was this device's crash guard that held the screen back.
  if (screenOff(screen.screenId)) {
    return screen.root.fallback ? <RenderNode node={screen.root.fallback} ctx={ctx} /> : (
      <ScreenOffCard
        canRetry={deviceTurnedOff(screen.screenId)}
        onRetry={() => { giveScreenBack(screen.screenId); tried((n) => n + 1); }}
      />
    );
  }
  // Pull-a-bot, when the screen asks for it: its Screen pulls a bot (PullBot.tsx).
  // The tree, through the blocks gate (blocks/ScreenTree.tsx): what the screen says it needs, its templates
  // expanded, its rules running, and its hosts in place. A screen that states no `needs` comes out the other
  // side as the same `<RenderNode node={screen.root} ctx={ctx}/>` it always was.
  return (
    <PullBotContext.Provider value={screen.pullBot ?? null}>
      <ScreenTree screen={screen} ctx={ctx} />
    </PullBotContext.Provider>
  );
}

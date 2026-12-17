/**
 * THE LAUNCH, DRAWN AND PLAYED: the glasses (the bot's red visor alone) on black, moving as the server's launch says
 * while the app gets ready, then opening as it says (launchCore.ts has the format; the motion is the server's).
 *
 * LaunchCurtain sits over the whole app from its first render. The native splash under it is plain black on both
 * platforms (app.config.ts), so the curtain starts from black: once every part is in it lifts the native splash from
 * under it (black over black, nothing seen) and fades its picture in (`enterMs`). It draws the glasses in three parts,
 * one over the other (the glass's paint, its light, and a black frame with the glass's shape cut out of it, which is
 * what gives the glass its shape), rig.points wide in the middle of the screen.
 *
 * A look of format 3 ENDS ON THE BOT'S FACE (launchCore.ts): once the app is ready, when the screen under the launch has the face
 * in its header (hasLaunchFace, said at the lift) and Reduce Motion is off, the wait finishes the swing it is in, and then the
 * glasses and the head fly to where the header draws the face (flightTo: the look's `land`, under the phone's safe-area top),
 * the black lifts, the head grows round them, one glint crosses the glass, and the app's own face (held back until `handAt`,
 * Image.tsx) is under the launch's identical one when it goes. With Reduce Motion, or any other screen underneath, it plays the
 * look's `calm` instead: the dissolve, as before.
 *
 * The wait is a loop on the native driver (a busy JavaScript thread at start-up cannot stutter it): one linear run of
 * the phase, the fields read through their keys. It opens once `first` ms have passed and the app has lifted it
 * (liftLaunch, from the splash gate), whichever is later: the opening runs on top of where the wait was, then `after`
 * ms of black, then nothing is drawn. With Reduce Motion on nothing moves while it waits. It comes up again, at once,
 * for a later wait (LaunchWait: the boot view after signing in) and opens the same way.
 *
 * The curtain draws behind a boundary of its own (the default export, at the end), because it sits outside the app's:
 * whatever goes wrong in it costs the launch and nothing else.
 */
import { Component, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Linking, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { num, obj, str } from "../sdui/knobs";
import {
  GROUND, flightTo, headPivot, openedForScreen, hideNativeSplash, isUp, isUpAgain, launchFaceUnder, liftLaunch, placeIn, raiseLaunch, readLook, releaseFace, releaseLaunch,
  watchLaunch, type Keys, type Look, type Rig,
} from "./launchCore";
import { artNow, fetchArt } from "./launchArt";
import { RIG } from "./launchRig";
import { LAUNCH_STARTER } from "./launchStarter";

/* eslint-disable @typescript-eslint/no-require-imports */
const BUILD_ART = { glass: require("../../assets/launch/glass.png"), light: require("../../assets/launch/streaks.png"), frame: require("../../assets/launch/frame.png") };
// The head the flight grows round the glasses (format 3): the build's own, never the server's, and not one of the parts the
// native splash waits for (it is drawn at nothing until the head grows).
const BUILD_HEAD = require("../../assets/launch/head.png");
/* eslint-enable @typescript-eslint/no-require-imports */
type Source = number | { uri: string };
type Sources = { glass: Source; light: Source; frame: Source };
/** Every image the curtain draws: the native splash is lifted once they are all in. */
const PARTS = Object.keys(BUILD_ART).length;
/** A wait shorter than this, ms, does not loop: it holds its first frame. */
const LOOP_MIN_MS = 120;

/**
 * OPENED BY THE KEYBOARD'S MIC: no launch. A tap on the keyboard's mic that finds nothing holding the microphone opens the app
 * at the screen that turns it on (flow_arm; or the one-capture handoff's screen), and the person is in the middle of writing
 * somewhere else: the glasses would only stand between the tap and that screen. So the curtain is black alone, and goes the
 * moment the app has the screen (no wait, no opening). Read once, from the link that opened the app.
 */
const forTheMic: Promise<boolean> = (async () => {
  try {
    const url = await Linking.getInitialURL();
    return openedForScreen(url, [str("kb.flow.armScreenId", "flow_arm"), str("kb.handoff.screenId", "keyboard_record")]);
  } catch {
    return false;
  }
})();

type Size = { w: number; h: number };
const sizeOf = (e: LayoutChangeEvent): Size => ({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

/** The launch the server last sent (the kept bootstrap's "app.splash.look"), compiled; else the copy this build carries. */
const lookOf = (): Look => readLook(obj("app.splash.look", {}), LAUNCH_STARTER, RIG as unknown as Rig);

/** The launch, and what to draw it with: the server's art where every image of it is on the phone, else the build's. */
type Drawn = { look: Look; src: Sources; art: boolean };
const buildDrawn = (look: Look): Drawn => ({ look: { ...look, art: null, rig: RIG as unknown as Rig }, src: BUILD_ART, art: false });
function drawnNow(): Drawn {
  try {
    const look = lookOf(), art = artNow(look);
    return art ? { look, src: { glass: { uri: art.glass }, light: { uri: art.light }, frame: { uri: art.frame } }, art: true } : buildDrawn(look);
  } catch {
    return buildDrawn(readLook(null, LAUNCH_STARTER, RIG as unknown as Rig));
  }
}

type Moving = Animated.AnimatedInterpolation<number> | number;
/**
 * The glasses, in their box: the glass's paint, the light over it moved across by `light` (points, each added), and
 * over both the black frame with the glass's shape cut out of it. Drawn from `rig` (the picture's geometry) and `src`.
 */
function Glasses({ view, rig, src, light, onPart, onFail }: {
  view: Size; rig: Rig; src: Sources; light: readonly Moving[]; onPart?: () => void; onFail?: () => void;
}) {
  const K = rig.points / rig.size, b = rig.box, l = rig.light, at = { position: "absolute" as const, ...placeIn(view, rig, b) }, w = at.width, h = at.height;
  // Half the black the frame has round the glass: how far inside the box the paint under it stops, so no line of it
  // shows at the frame's edge.
  const edge = Math.max(0, ((rig.glass.x - b.x) / 2) * K);
  // EVERY LAYER HAS ITS OWN WIDTH AND HEIGHT, in points. An image placed only by top/left/right/bottom: 0 is drawn at its
  // own pixel size on a phone (the glass came out four times too big, cut off by its box): nothing here relies on that.
  const whole = { position: "absolute" as const, left: 0, top: 0, width: w, height: h };
  return (
    <View style={[at, styles.clip]}>
      <View style={[{ position: "absolute", left: edge, top: edge, width: w - 2 * edge, height: h - 2 * edge }, styles.clip]}>
        <View style={{ position: "absolute", left: -edge, top: -edge, width: w, height: h }}>
          <Image source={src.glass} style={whole} resizeMode="stretch" fadeDuration={0} onLoad={onPart} onError={onFail} />
          <Animated.Image source={src.light} resizeMode="stretch" fadeDuration={0} onLoad={onPart} onError={onFail}
            style={{ position: "absolute", left: (l.x - b.x) * K, top: (l.y - b.y) * K, width: l.w * K, height: l.h * K, transform: light.map((x) => ({ translateX: x })) }} />
        </View>
      </View>
      <Image source={src.frame} style={whole} resizeMode="stretch" fadeDuration={0} onLoad={onPart} onError={onFail} />
    </View>
  );
}

/** A field's first value: where the launch has it before anything moves. */
const firstOf = (k: Keys) => k.outputRange[0] ?? 0;

/**
 * The boot view: the app waiting with nothing to show. It is the launch's own picture, standing still (the glasses on
 * black as the wait starts them), and it brings the curtain back up over itself, so the wait looks as the launch did
 * and ends as it did. At a cold start the curtain is still up from the launch and neither call does anything.
 */
export function LaunchWait({ onto }: { onto?: { readonly current: string | undefined } }) {
  const [view, setView] = useState<Size | null>(null);
  const [drawn, setDrawn] = useState(drawnNow);
  useEffect(() => {
    raiseLaunch();
    return () => releaseLaunch(onto?.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const w = drawn.look.motion.wait, K = drawn.look.rig.points / drawn.look.rig.size;
  return (
    <View style={styles.ground} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      {view && !drawn.look.off ? (
        <View style={[styles.fill, { opacity: firstOf(w.shown), transform: [{ scale: firstOf(w.scale) }] }]}>
          <Glasses view={view} rig={drawn.look.rig} src={drawn.src} light={[firstOf(w.light) * K]}
            onFail={() => setDrawn((d) => (d.art ? buildDrawn(d.look) : d))} />
        </View>
      ) : null}
    </View>
  );
}

function Curtain() {
  const [shown, setShown] = useState(isUp);
  const [view, setView] = useState<Size | null>(null);
  const [still, setStill] = useState(false);
  // What it draws and how it moves: the server's launch, read again each time it comes up.
  const [drawn, setDrawn] = useState(drawnNow);
  const now = useRef(drawn);
  // Going: how it opens. "fly": the flight to the header's face. "calm": the dissolve.
  const [going, setGoing] = useState<false | "fly" | "calm">(false);
  const insets = useSafeAreaInsets();
  // When the app opens whatever the launch is doing.
  const capMs = num("app.splash.maxHoldMs", 7000);
  const wait = useRef(new Animated.Value(0)).current;   // the wait's loop, 0 to 1, over and over
  const open = useRef(new Animated.Value(0)).current;   // the opening, 0 to 1
  // The picture fades in from black: the native splash is the black alone, on both platforms.
  const enter = useRef(new Animated.Value(0)).current;
  // One life of the curtain, from coming up to gone. A later one makes every timer and callback of this one stale.
  const life = useRef({ id: 0, parts: 0, begun: false, ready: false, down: false, going: false, timers: [] as ReturnType<typeof setTimeout>[] }).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  const stillNow = useRef(false);
  // Opened by the keyboard's mic (forTheMic): black alone, gone at once.
  const [bare, setBare] = useState(false);
  const bareNow = useRef(false);

  const later = (f: () => void, ms: number) => { const id = life.id; life.timers.push(setTimeout(() => { if (id === life.id) f(); }, ms)); };
  const clear = () => { for (const t of life.timers) clearTimeout(t); life.timers = []; loop.current?.stop(); loop.current = null; };
  // After a launch, with the bootstrap the app has fetched since: the server's art, for the next one.
  const fetchNext = () => { try { void fetchArt(lookOf()); } catch { /* the build's art stands */ } };

  // It goes once the launch has shown enough of itself and the app has lifted it.
  const go = useRef(() => {
    if (!life.ready || !life.down || life.going) return;
    life.going = true;
    if (bareNow.current) { clear(); hideNativeSplash(); releaseFace(); life.parts = 0; setShown(false); fetchNext(); return; }
    if (now.current.look.off) { hideNativeSplash(); releaseFace(); fetchNext(); return; }
    // The flight needs a look that has one, a face under it to land on, and Reduce Motion off; else the dissolve, and the app's own face shows at once.
    const flies = !stillNow.current && now.current.look.motion.land !== null && launchFaceUnder();
    if (!flies) releaseFace();
    setGoing(flies ? "fly" : "calm");
  }).current;

  // Every part is on screen: the native splash can go, and the launch can play.
  const begin = useRef(() => {
    if (life.begun) return;
    life.begun = true;
    const id = life.id, again = isUpAgain(), m = now.current.look.motion.wait;
    requestAnimationFrame(() => {
      hideNativeSplash();
      if (id !== life.id) return;
      Animated.timing(enter, { toValue: 1, duration: again ? 0 : now.current.look.enterMs, useNativeDriver: true }).start();
      if (!stillNow.current && m.length >= LOOP_MIN_MS) {
        later(() => {
          loop.current = Animated.loop(Animated.timing(wait, { toValue: 1, duration: m.length, easing: Easing.linear, useNativeDriver: true }));
          loop.current.start();
        }, again ? 0 : m.hold);
      }
      // A cold start shows `first` ms of the launch before it opens; a later wait opens as soon as it may.
      later(() => { life.ready = true; go(); }, again ? 0 : Math.min(m.first, capMs));
    });
  }).current;
  const part = useRef(() => { life.parts += 1; if (life.parts >= PARTS) begin(); }).current;
  // The server's art would not draw: the build's own, at once; the native splash goes when that is in.
  const fail = useRef(() => {
    if (!now.current.art) return;
    now.current = buildDrawn(now.current.look);
    life.parts = 0;
    setDrawn(now.current);
  }).current;

  // Up: at the app's first render, and again for a later wait.
  const rise = useRef(() => {
    clear();
    Object.assign(life, { id: life.id + 1, begun: false, ready: false, down: !isUp(), going: false });
    const d = drawnNow();
    now.current = d;
    setDrawn(d);
    open.stopAnimation(); wait.stopAnimation();
    open.setValue(0); wait.setValue(0);
    if (d.art && !isUpAgain()) enter.setValue(0);
    setGoing(false);
    if (d.look.off) {
      // No launch: the native splash stays until the app is ready, and a later wait is the boot view alone.
      setShown(false);
      life.ready = true;
      later(() => { liftLaunch(); go(); }, capMs);
      return;
    }
    setShown(true);
    // Parts that never say they loaded (or were in already, from the life before) still let the native splash go.
    if (life.parts >= PARTS) begin(); else later(begin, 700);
    // Nothing holds the launch forever: the app's own floor (the splash gate) lifts it, and so does this.
    later(() => { life.ready = true; liftLaunch(); go(); }, capMs);
  }).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (on) { stillNow.current = true; setStill(true); } }, () => {});
    if (isUp()) rise();
    // The keyboard's mic opened the app: no glasses, no wait, and it goes as soon as the app lifts it.
    void forTheMic.then((yes) => {
      if (!yes || life.going || isUpAgain()) return;
      bareNow.current = true;
      setBare(true);
      loop.current?.stop();
      loop.current = null;
      life.ready = true;
      hideNativeSplash();
      go();
    });
    const off = watchLaunch(() => {
      if (isUp()) { if (life.down || life.id === 0) rise(); return; }
      life.down = true;
      go();
    });
    return () => { off(); clear(); life.id += 1; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Going: the opening, on top of where the wait was; then its black; then nothing is drawn at all. A flight first lets the wait
  // finish the swing it is in, so the light is at rest as the glasses leave, and lets the app's own face show at `handAt`.
  useEffect(() => {
    if (!going) return;
    const id = life.id, l = now.current.look, o = going === "fly" ? l.motion.open : l.motion.calm, m = l.motion.wait;
    const gone = () => { if (id !== life.id) return; clear(); releaseFace(); life.parts = 0; setShown(false); setGoing(false); fetchNext(); };
    let ran = false;
    const run = () => {
      if (ran || id !== life.id) return;
      ran = true;
      if (going === "fly") later(releaseFace, o.handAt);
      if (o.length === 0) { later(gone, o.after); return; }
      Animated.timing(open, { toValue: 1, duration: o.length, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => { if (finished) later(gone, o.after); });
      later(gone, o.length + o.after + 600);   // should the animation never say it ended
    };
    if (going !== "fly") { run(); return; }
    loop.current?.stop();
    loop.current = null;
    // The wait's own progress (0 to 1 over one swing), read back from the native driver: 0 is the light at rest, and so is 1.
    wait.stopAnimation((p) => {
      if (id !== life.id) return;
      const left = Math.round(m.length * (1 - p));
      if (p < 0.005 || left < 30) run();
      else Animated.timing(wait, { toValue: 1, duration: left, easing: Easing.linear, useNativeDriver: true }).start(run);
    });
    later(run, m.length + 300);   // should the driver never answer
  }, [going]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every field, read through its keys: the wait's on the loop, the opening's on the opening.
  const look = drawn.look, rig = look.rig, K = rig.points / rig.size, land = look.motion.land;
  const phase = going === "fly" ? look.motion.open : look.motion.calm;
  const top = insets.top;
  const play = useMemo(() => {
    const on = (v: Animated.Value, k: Keys, times = 1) => v.interpolate<number>({ inputRange: k.inputRange, outputRange: k.outputRange.map((x) => x * times), extrapolate: "clamp" });
    const from = (v: Animated.Value, k: Keys, f: (x: number) => number) => v.interpolate<number>({ inputRange: k.inputRange, outputRange: k.outputRange.map(f), extrapolate: "clamp" });
    const w = look.motion.wait, o = phase;
    // The flight's way: the whole translation to the landing, and how the head grows about the glasses' middle, not its own.
    const fl = land && view ? flightTo(view, top, land, rig) : { dx: 0, dy: 0, end: 1 }, hp = headPivot(rig);
    return {
      waitLight: on(wait, w.light, K), waitScale: on(wait, w.scale), waitShown: on(wait, w.shown),
      openLight: on(open, o.light, K), openScale: on(open, o.scale), openShown: on(open, o.shown), curtain: on(open, o.curtain),
      ground: on(open, o.ground), flyX: on(open, o.fly, fl.dx), flyY: on(open, o.fly, fl.dy), size: on(open, o.size),
      face: on(open, o.face), faceScale: on(open, o.faceScale), faceX: from(open, o.faceScale, (s) => (1 - s) * hp.x), faceY: from(open, o.faceScale, (s) => (1 - s) * hp.y),
    };
  }, [wait, open, look, K, phase, view, top, land, rig]);
  const w0 = look.motion.wait;
  const headAt = land && rig.head && view ? placeIn(view, rig, rig.head) : null;

  if (!shown) return null;
  if (bare) return <View style={styles.ground} pointerEvents="none" />;
  return (
    <Animated.View style={[styles.fill, { opacity: play.curtain }]} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      <Animated.View style={[styles.ground, { opacity: play.ground }]} />
      {view ? (
        <Animated.View style={[styles.fill, { opacity: enter }]}>
          <Animated.View style={[styles.fill, { transform: [{ translateX: play.flyX }, { translateY: play.flyY }, { scale: play.size }] }]}>
            {headAt ? (
              <Animated.Image source={BUILD_HEAD} resizeMode="stretch" fadeDuration={0}
                style={{ position: "absolute", ...headAt, opacity: play.face, transform: [{ translateX: play.faceX }, { translateY: play.faceY }, { scale: play.faceScale }] }} />
            ) : null}
            <Animated.View style={[styles.fill, { opacity: play.openShown, transform: [{ scale: play.openScale }] }]}>
              <Animated.View style={[styles.fill, { opacity: still ? firstOf(w0.shown) : play.waitShown, transform: [{ scale: still ? firstOf(w0.scale) : play.waitScale }] }]}>
                <Glasses view={view} rig={rig} src={drawn.src} light={[still ? firstOf(w0.light) * K : play.waitLight, play.openLight]} onPart={part} onFail={fail} />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/**
 * The curtain, behind a boundary of its own.
 *
 * It is drawn over the whole app and OUTSIDE the app's ErrorBoundary (App.tsx), from the very first render, before
 * any effect has run and before the app has fetched anything. A throw while it draws would take the root down with
 * nothing to catch it. So whatever goes wrong in here, the launch is lifted and the curtain simply draws nothing:
 * the app opens.
 */
export default class LaunchCurtain extends Component<Record<string, never>, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(e: unknown) {
    // eslint-disable-next-line no-console
    console.warn("[Tailzu] the launch could not be drawn:", e);
    liftLaunch();   // nothing else would: the native splash is still up under this.
  }

  render() {
    return this.state.failed ? null : <Curtain />;
  }
}

const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const styles = StyleSheet.create({
  fill,
  ground: { ...fill, backgroundColor: GROUND },
  clip: { overflow: "hidden" },
});

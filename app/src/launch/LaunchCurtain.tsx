/**
 * THE LAUNCH, DRAWN: the glasses (the bot's red visor alone) on black, the light on the glass swaying a little, and
 * then the glasses dissolving into the black and the app there at once (launchCore.ts has the numbers and the reasons).
 *
 * LaunchCurtain sits over the whole app from its first render. It draws the splash's glasses in three parts, one over
 * the other (launchRig.ts: the glass's paint, its light, and a black frame with the glass's shape cut out of it, which
 * is what gives the glass its shape, exact at every corner), the size and in the place iOS's native splash has the
 * whole picture (RIG.points wide, in the middle of the screen) on the same black, and once every part is in it lifts
 * the native splash from under it, so on iOS the join is one picture replacing itself. Android's
 * native splash is the black alone: there the glasses fade in with this. Then the light sways, across and back, a loop
 * on the native driver that a busy JavaScript thread during start-up cannot stutter, for as long as the app needs.
 *
 * It opens once the light has made its first pass and the app has lifted it (liftLaunch, from the splash gate when
 * there is something to see), whichever comes later: the glasses dissolve into the black, the black stands a beat,
 * and the curtain is gone at once, the app under it. With Reduce Motion on nothing sways; the dissolve is the same.
 *
 * It comes up again, at once, for a later wait (LaunchWait: the boot view after signing in) and opens the same way.
 *
 * The curtain draws behind a boundary of its own (the default export, at the end), because it sits outside the app's:
 * whatever goes wrong in it costs the launch and nothing else.
 */
import { Component, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { num, obj } from "../sdui/knobs";
import {
  GROUND, LOOK_KNOB, SWAY_MIN_MS, beatTimes, firstMs, hideNativeSplash, isUp, isUpAgain, liftLaunch, openKeys, placeIn, raiseLaunch,
  readLook, releaseLaunch, swayKeys, watchLaunch, type Look, type Rig,
} from "./launchCore";
import { artNow, fetchArt } from "./launchArt";
import { RIG } from "./launchRig";

/* eslint-disable @typescript-eslint/no-require-imports */
const BUILD_ART = { glass: require("../../assets/launch/glass.png"), light: require("../../assets/launch/streaks.png"), frame: require("../../assets/launch/frame.png") };
/* eslint-enable @typescript-eslint/no-require-imports */
type Sources = { glass: number | { uri: string }; light: number | { uri: string }; frame: number | { uri: string } };
/** Every image the curtain draws: the native splash is lifted once they are all in. */
const PARTS = Object.keys(BUILD_ART).length;

type Size = { w: number; h: number };
const sizeOf = (e: LayoutChangeEvent): Size => ({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

/**
 * The launch as the server has it now (app.splash.look, launchCore readLook), and what to draw it with: the server's
 * art where every image of it is on the phone (launchArt), else the build's own, which is the native splash exactly.
 */
type Drawn = { look: Look; src: Sources; theirs: boolean };
function lookNow(): Drawn {
  try {
    const look = readLook(obj("app.splash.look", LOOK_KNOB), RIG as unknown as Rig);
    const art = artNow(look);
    return art ? { look, src: { glass: { uri: art.glass }, light: { uri: art.light }, frame: { uri: art.frame } }, theirs: true } : { look: { ...look, art: null, rig: { ...look.rig, ...buildShape(look.rig) } }, src: BUILD_ART, theirs: false };
  } catch {
    return { look: readLook(null, RIG as unknown as Rig), src: BUILD_ART, theirs: false };
  }
}
/** Without the server's art its rig cannot stand: the build's geometry, with the sway the server set. */
const buildShape = (r: Rig): Partial<Rig> => ({ size: RIG.size, points: RIG.points, box: { ...RIG.box }, light: { ...RIG.light }, glass: { ...RIG.glass }, sway: r.sway });

/**
 * The glasses, in their box: the glass's paint, the light over it moved `light` points across, and over both the
 * black frame with the glass's shape cut out of it. Drawn from `rig` (the picture's geometry) and `src` (its images).
 */
function Glasses({ view, rig, src, light, onPart, onFail }: {
  view: Size; rig: Rig; src: Sources; light: Animated.AnimatedInterpolation<number> | number; onPart?: () => void; onFail?: () => void;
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
            style={{ position: "absolute", left: (l.x - b.x) * K, top: (l.y - b.y) * K, width: l.w * K, height: l.h * K, transform: [{ translateX: light }] }} />
        </View>
      </View>
      <Image source={src.frame} style={whole} resizeMode="stretch" fadeDuration={0} onLoad={onPart} onError={onFail} />
    </View>
  );
}

/** The light where the splash has it: at the start of its sway, points. */
const restOf = (rig: Rig) => (rig.sway.from * rig.points) / rig.size;

/**
 * The boot view: the app waiting with nothing to show. It is the launch's own picture, standing still (the glasses on
 * black), and it brings the curtain back up over itself, so the wait looks as the launch did and ends as it did: when
 * this goes, the curtain opens (`onto.current`, the ground of what the app shows next, goes with the release). At a
 * cold start the curtain is still up from the launch and neither call does anything: that lift is the splash gate's.
 */
export function LaunchWait({ onto }: { onto?: { readonly current: string | undefined } }) {
  const [view, setView] = useState<Size | null>(null);
  const [drawn, setDrawn] = useState(lookNow);
  useEffect(() => {
    raiseLaunch();
    return () => releaseLaunch(onto?.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={styles.ground} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      {view && !drawn.look.off ? (
        <Glasses view={view} rig={drawn.look.rig} src={drawn.src} light={restOf(drawn.look.rig)}
          onFail={() => setDrawn((d) => (d.theirs ? { look: { ...d.look, art: null, rig: { ...d.look.rig, ...buildShape(d.look.rig) } }, src: BUILD_ART, theirs: false } : d))} />
      ) : null}
    </View>
  );
}

function Curtain() {
  const [shown, setShown] = useState(isUp);
  const [view, setView] = useState<Size | null>(null);
  const [still, setStill] = useState(false);
  // What it draws and how, the server's (app.splash.look), read again each time it comes up.
  const [drawn, setDrawn] = useState(lookNow);
  const drawnNow = useRef(drawn);
  // Going, from the moment it starts to.
  const [going, setGoing] = useState(false);
  // The beats, from the server's knobs where it set them, held inside their bounds (launchCore beatTimes). The
  // fallbacks are BEATS's (launchCore.test.ts holds them together); written out, so the knob manifest lists them.
  const beats = useMemo(() => beatTimes({ holdMs: num("app.splash.holdMs", 200), moveMs: num("app.splash.moveMs", 1400), openMs: num("app.splash.openMs", 700) }), []);
  // When the app opens whatever the launch is doing.
  const capMs = num("app.splash.maxHoldMs", 7000);
  const sway = useRef(new Animated.Value(0)).current;   // one whole sway of the light, 0 to 1, over and over
  const open = useRef(new Animated.Value(0)).current;   // the opening, 0 to 1
  // The glasses: there at once where the native splash had them (iOS, the build's art); fading in where it had none.
  const enter = useRef(new Animated.Value(Platform.OS === "ios" && !drawn.theirs ? 1 : 0)).current;
  // One life of the curtain, from coming up to gone. A later one makes every timer and callback of this one stale.
  const life = useRef({ id: 0, parts: 0, begun: false, ready: false, down: false, going: false, timers: [] as ReturnType<typeof setTimeout>[] }).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  const stillNow = useRef(false);

  const later = (f: () => void, ms: number) => { const id = life.id; life.timers.push(setTimeout(() => { if (id === life.id) f(); }, ms)); };
  const clear = () => { for (const t of life.timers) clearTimeout(t); life.timers = []; loop.current?.stop(); loop.current = null; };
  // After a launch, with the knobs the app has fetched since: the server's art for the next one.
  const fetchNext = () => { try { void fetchArt(readLook(obj("app.splash.look", LOOK_KNOB), RIG as unknown as Rig)); } catch { /* the build's art stands */ } };

  // It goes once the launch has shown enough of itself and the app has lifted it.
  const go = useRef(() => {
    if (!life.ready || !life.down || life.going) return;
    life.going = true;
    if (drawnNow.current.look.off) { hideNativeSplash(); fetchNext(); return; }
    setGoing(true);
  }).current;

  // Every part is on screen: the native splash can go, and the launch can play.
  const begin = useRef(() => {
    if (life.begun) return;
    life.begun = true;
    const id = life.id, again = isUpAgain(), look = drawnNow.current.look;
    requestAnimationFrame(() => {
      hideNativeSplash();
      if (id !== life.id) return;
      Animated.timing(enter, { toValue: 1, duration: again ? 0 : look.enterMs, useNativeDriver: true }).start();
      if (!stillNow.current && beats.moveMs >= SWAY_MIN_MS) {
        later(() => {
          loop.current = Animated.loop(Animated.timing(sway, { toValue: 1, duration: 2 * beats.moveMs, easing: Easing.linear, useNativeDriver: true }));
          loop.current.start();
        }, again ? 0 : beats.holdMs);
      }
      // A cold start shows the hold and the light's first pass before it opens; a later wait opens as soon as it may.
      later(() => { life.ready = true; go(); }, again ? 0 : Math.min(firstMs(beats), capMs));
    });
  }).current;
  const part = useRef(() => { life.parts += 1; if (life.parts >= PARTS) begin(); }).current;
  // The server's art would not draw: the build's own, at once, and the native splash goes when that is in.
  const fail = useRef(() => {
    const d = drawnNow.current;
    if (!d.theirs) return;
    const back: Drawn = { look: { ...d.look, art: null, rig: { ...d.look.rig, ...buildShape(d.look.rig) } }, src: BUILD_ART, theirs: false };
    drawnNow.current = back;
    life.parts = 0;
    setDrawn(back);
  }).current;

  // Up: at the app's first render, and again for a later wait.
  const rise = useRef(() => {
    clear();
    Object.assign(life, { id: life.id + 1, begun: false, ready: false, down: !isUp(), going: false });
    const d = lookNow();
    drawnNow.current = d;
    setDrawn(d);
    open.stopAnimation(); sway.stopAnimation();
    open.setValue(0); sway.setValue(0);
    if (d.theirs && !isUpAgain()) enter.setValue(0);
    setGoing(false);
    if (d.look.off) {
      // No launch: the native splash stays until the app is ready (go), and a later wait is the boot view alone.
      setShown(false);
      life.ready = true;
      later(() => { liftLaunch(); go(); }, capMs);
      return;
    }
    setShown(true);
    // Parts that never say they loaded (or were in already, from the life before) still let the native splash go.
    if (life.parts >= PARTS) begin(); else later(begin, 700);
    // Nothing holds the launch forever: the app's own floor (the splash gate) lifts it, and so does this, should the
    // app never get that far.
    later(() => { life.ready = true; liftLaunch(); go(); }, capMs);
  }).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (on) { stillNow.current = true; setStill(true); } }, () => {});
    if (isUp()) rise();
    const off = watchLaunch(() => {
      if (isUp()) { if (life.down || life.id === 0) rise(); return; }
      life.down = true;
      go();
    });
    return () => { off(); clear(); life.id += 1; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Going, as the look says: "dissolve", the glasses fade into the black, the black stands a beat, then nothing is
  // drawn at all; "fade", the whole curtain fades onto the app; "cut", the app at once.
  useEffect(() => {
    if (!going) return;
    const id = life.id, look = drawnNow.current.look;
    const gone = () => { if (id !== life.id) return; clear(); life.parts = 0; setShown(false); setGoing(false); fetchNext(); };
    if (look.opening === "cut" || beats.openMs === 0) { later(gone, look.opening === "dissolve" ? look.blackMs : 0); return; }
    const after = look.opening === "dissolve" ? look.blackMs : 0;
    Animated.timing(open, { toValue: 1, duration: beats.openMs, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => { if (finished) later(gone, after); });
    later(gone, beats.openMs + after + 600);   // should the animation never say it ended
  }, [going]); // eslint-disable-line react-hooks/exhaustive-deps

  const rig = drawn.look.rig, K = rig.points / rig.size;
  const play = useMemo(() => {
    const s = swayKeys(), o = openKeys();
    const on = (v: Animated.Value, k: { inputRange: number[]; outputRange: number[] }) => v.interpolate<number>({ ...k, extrapolate: "clamp" });
    return {
      light: on(sway, { inputRange: s.inputRange, outputRange: s.outputRange.map((v) => (rig.sway.from + rig.sway.by * v) * K) }),
      breath: on(sway, { inputRange: s.inputRange, outputRange: s.outputRange.map((v) => 1 + (drawn.look.breath - 1) * v) }),
      out: on(open, o.out),
    };
  }, [sway, open, rig, K, drawn.look.breath]);
  const fades = drawn.look.opening === "fade";

  if (!shown) return null;
  return (
    <Animated.View style={[styles.ground, fades ? { opacity: play.out } : null]} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      {view ? (
        <Animated.View style={[styles.fill, { opacity: enter }]}>
          {/* The glasses: breathing a little with the light's sway; dissolving into the black as it opens. */}
          <Animated.View style={[styles.fill, { opacity: fades ? 1 : play.out, transform: still ? [] : [{ scale: play.breath }] }]}>
            <Glasses view={view} rig={rig} src={drawn.src} light={still ? restOf(rig) : play.light} onPart={part} onFail={fail} />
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

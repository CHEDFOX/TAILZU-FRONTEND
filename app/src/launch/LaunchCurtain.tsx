/**
 * THE LAUNCH, DRAWN: the glasses (the bot's red visor alone) on black, the light on the glass swaying a little, and
 * then the glass opening onto the app (launchCore.ts has the numbers and the reasons).
 *
 * LaunchCurtain sits over the whole app from its first render. It draws the splash's glasses in three parts, one over
 * the other (launchRig.ts: the glass's paint, its light, and a black frame with the glass's shape cut out of it, which
 * is what gives the glass its shape, exact at every corner), the size and in the place iOS's native splash has the
 * whole picture (RIG.points wide, in the middle of the screen) on the same black, and once every part is in it lifts
 * the native splash from under it, so on iOS the join is one picture replacing itself. Android's
 * native splash is the black alone: there the glasses fade in with this. Then the light sways, across and back, a loop
 * on the native driver that a busy JavaScript thread during start-up cannot stutter, for as long as the app needs.
 *
 * It opens once the light has made its first pass and the app has lifted it (liftLaunch(ground), from the splash
 * gate when there is something to see), whichever comes later. A soft light in the app's first screen's colour comes
 * on inside the glass and grows out of it while the glasses melt away toward you; when it is the whole screen the
 * curtain fades and the app is under it, the same colour. Every curve is eased at both ends and nothing has an edge. With nothing to open onto (a first screen as dark as the launch, or no colour
 * said), or with Reduce Motion on, it only fades; with Reduce Motion nothing sways either.
 *
 * It comes up again, at once, for a later wait (LaunchWait: the boot view after signing in) and opens the same way.
 *
 * The curtain draws behind a boundary of its own (the default export, at the end), because it sits outside the app's:
 * whatever goes wrong in it costs the launch and nothing else.
 */
import { Component, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { num } from "../sdui/knobs";
import {
  BREATH, FADE_MS, GROUND, SWAY_MIN_MS, beatTimes, coverScale, firstMs, hideNativeSplash, isUp, isUpAgain, launchOnto, liftLaunch,
  openKeys, raiseLaunch, releaseLaunch, swayKeys, watchLaunch,
} from "./launchCore";
import { RIG } from "./launchRig";

/* eslint-disable @typescript-eslint/no-require-imports */
const ART = { glass: require("../../assets/launch/glass.png"), light: require("../../assets/launch/streaks.png"), frame: require("../../assets/launch/frame.png"), bloom: require("../../assets/launch/bloom.png") };
/* eslint-enable @typescript-eslint/no-require-imports */
/** Every image the curtain draws: the native splash is lifted once they are all in. */
const PARTS = Object.keys(ART).length;

/** Points on screen for each px of the splash's picture. */
const K = RIG.points / RIG.size;
type Size = { w: number; h: number };
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
/** Where a box of the picture lands in a view: the picture RIG.points wide in the view's middle, as iOS's native splash puts it. */
const place = (v: Size, b: Box) => ({
  position: "absolute" as const,
  left: (v.w - RIG.points) / 2 + b.x * K, top: (v.h - RIG.points) / 2 + b.y * K, width: b.w * K, height: b.h * K,
});
/** The light where the splash has it: at the start of its sway. */
const REST = RIG.sway.from * K;
const sizeOf = (e: LayoutChangeEvent): Size => ({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

/**
 * The glasses, in their box: the glass's paint, the light over it moved `light` points across (the box cuts it off),
 * and over both the black frame with the glass's shape cut out of it.
 */
function Glasses({ view, light, onPart }: { view: Size; light: Animated.AnimatedInterpolation<number> | number; onPart?: () => void }) {
  const b = RIG.box, l = RIG.light;
  return (
    <View style={[place(view, b), styles.clip]}>
      <Image source={ART.glass} style={styles.fill} fadeDuration={0} onLoad={onPart} />
      <Animated.Image source={ART.light} fadeDuration={0} onLoad={onPart}
        style={{ position: "absolute", left: (l.x - b.x) * K, top: (l.y - b.y) * K, width: l.w * K, height: l.h * K, transform: [{ translateX: light }] }} />
      <Image source={ART.frame} style={styles.fill} fadeDuration={0} onLoad={onPart} />
    </View>
  );
}

/**
 * The boot view: the app waiting with nothing to show. It is the launch's own picture, standing still (the glasses on
 * black), and it brings the curtain back up over itself, so the wait looks as the launch did and ends as it did: when
 * this goes, the curtain opens onto `onto.current`, the ground of what the app shows next (launchCore groundOf). At a
 * cold start the curtain is still up from the launch and neither call does anything: that lift is the splash gate's.
 */
export function LaunchWait({ onto }: { onto?: { readonly current: string | undefined } }) {
  const [view, setView] = useState<Size | null>(null);
  useEffect(() => {
    raiseLaunch();
    return () => releaseLaunch(onto?.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={styles.ground} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      {view ? <Glasses view={view} light={REST} /> : null}
    </View>
  );
}

function Curtain() {
  const [shown, setShown] = useState(isUp);
  const [view, setView] = useState<Size | null>(null);
  const [still, setStill] = useState(false);
  // What it is opening onto, from the moment it starts to go: a colour, or "fade" with none.
  const [going, setGoing] = useState<string | null>(null);
  // The beats, from the server's knobs where it set them, held inside their bounds (launchCore beatTimes). The
  // fallbacks are BEATS's (launchCore.test.ts holds them together); written out, so the knob manifest lists them.
  const beats = useMemo(() => beatTimes({ holdMs: num("app.splash.holdMs", 200), moveMs: num("app.splash.moveMs", 1400), openMs: num("app.splash.openMs", 850) }), []);
  // When the app opens whatever the launch is doing.
  const capMs = num("app.splash.maxHoldMs", 7000);
  const sway = useRef(new Animated.Value(0)).current;   // one whole sway of the light, 0 to 1, over and over
  const open = useRef(new Animated.Value(0)).current;   // the opening, 0 to 1
  const fade = useRef(new Animated.Value(1)).current;   // the curtain itself
  // The glasses: there at once where the native splash had them (iOS); fading in where it had none.
  const enter = useRef(new Animated.Value(Platform.OS === "ios" ? 1 : 0)).current;
  // One life of the curtain, from coming up to gone. A later one makes every timer and callback of this one stale.
  const life = useRef({ id: 0, parts: 0, begun: false, ready: false, down: false, going: false, timers: [] as ReturnType<typeof setTimeout>[] }).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  const stillNow = useRef(false);

  const later = (f: () => void, ms: number) => { const id = life.id; life.timers.push(setTimeout(() => { if (id === life.id) f(); }, ms)); };
  const clear = () => { for (const t of life.timers) clearTimeout(t); life.timers = []; loop.current?.stop(); loop.current = null; };

  // It goes once the launch has shown enough of itself and the app has lifted it.
  const go = useRef(() => {
    if (!life.ready || !life.down || life.going) return;
    life.going = true;
    setGoing((stillNow.current ? null : launchOnto()) ?? "fade");
  }).current;

  // Every part is on screen: the native splash can go, and the launch can play.
  const begin = useRef(() => {
    if (life.begun) return;
    life.begun = true;
    const id = life.id, again = isUpAgain();
    requestAnimationFrame(() => {
      hideNativeSplash();
      if (id !== life.id) return;
      Animated.timing(enter, { toValue: 1, duration: again ? 0 : 420, useNativeDriver: true }).start();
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

  // Up: at the app's first render, and again for a later wait.
  const rise = useRef(() => {
    clear();
    Object.assign(life, { id: life.id + 1, begun: false, ready: false, down: !isUp(), going: false });
    fade.stopAnimation(); open.stopAnimation(); sway.stopAnimation();
    fade.setValue(1); open.setValue(0); sway.setValue(0);
    setGoing(null);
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

  // Going: the opening, where there is a colour to open onto, and the fade; then nothing is drawn at all.
  useEffect(() => {
    if (!going) return;
    const id = life.id, steps: Animated.CompositeAnimation[] = [];
    if (going !== "fade" && beats.openMs > 0) steps.push(Animated.timing(open, { toValue: 1, duration: beats.openMs, easing: Easing.linear, useNativeDriver: true }));
    steps.push(Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }));
    const gone = () => { if (id !== life.id) return; clear(); life.parts = 0; setShown(false); setGoing(null); };
    Animated.sequence(steps).start(({ finished }) => { if (finished) gone(); });
    later(gone, beats.openMs + FADE_MS + 600);   // should the animation never say it ended
  }, [going]); // eslint-disable-line react-hooks/exhaustive-deps

  // The keys, once the view's size says how far the bloom must grow to cover it.
  const bloomSize = RIG.glass.w * K;
  const play = useMemo(() => {
    if (!view) return null;
    const s = swayKeys(), o = openKeys(coverScale(view.w, view.h, bloomSize, RIG.bloom.core));
    const on = (v: Animated.Value, k: { inputRange: number[]; outputRange: number[] }) => v.interpolate<number>({ ...k, extrapolate: "clamp" });
    return {
      light: on(sway, { inputRange: s.inputRange, outputRange: s.outputRange.map((v) => (RIG.sway.from + RIG.sway.by * v) * K) }),
      breath: on(sway, { inputRange: s.inputRange, outputRange: s.outputRange.map((v) => 1 + (BREATH - 1) * v) }),
      bloom: on(open, o.bloom), grow: on(open, o.grow), round: on(open, o.round), glassOut: on(open, o.glassOut), glassGrow: on(open, o.glassGrow), fill: on(open, o.fill),
    };
  }, [view, sway, open, bloomSize]);
  const onto = going && going !== "fade" ? going : GROUND;

  if (!shown) return null;
  return (
    <Animated.View style={[styles.ground, { opacity: fade }]} pointerEvents="none" onLayout={(e) => setView(sizeOf(e))}>
      {view && play ? (
        <>
          <Animated.View style={[styles.fill, { opacity: enter }]}>
            {/* The glasses: breathing a little with the light's sway; melting away, toward you, as it opens. */}
            <Animated.View style={[styles.fill, { opacity: play.glassOut, transform: still ? [] : [{ scale: play.breath }, { scale: play.glassGrow }] }]}>
              <Glasses view={view} light={still ? REST : play.light} onPart={part} />
            </Animated.View>
          </Animated.View>
          {/* The opening: a soft light in the app's colour, on inside the glass and growing until it is the whole
              screen; then that colour over everything, so the last frame is the app's ground exactly. */}
          <Animated.Image source={ART.bloom} fadeDuration={0} onLoad={part} tintColor={onto}
            style={{ position: "absolute", left: (view.w - bloomSize) / 2, top: (view.h - bloomSize) / 2, width: bloomSize, height: bloomSize, opacity: play.bloom, transform: [{ scale: play.grow }, { scaleY: play.round }] }} />
          <Animated.View style={[styles.fill, { backgroundColor: onto, opacity: play.fill }]} />
        </>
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

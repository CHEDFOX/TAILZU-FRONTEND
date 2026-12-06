/**
 * THE LAUNCH, DRAWN: the splash's picture (the face in deep black with its red visor, as big as the app icon has it, on
 * white: its sides off the screen's edges, the head going on down past the bottom); the head's push, its antennas
 * swinging by physics and the light sliding on its glass; then black, at once, and only the visor is left; then the app
 * (launchCore.ts has the numbers and the physics).
 *
 * LaunchCurtain sits over the whole app from its first render. It draws the picture in its parts (launchRig.ts: the
 * face, the light, each antenna's three links) placed the way iOS's native splash places the whole (scaled to cover,
 * centred) on the same white, and once every part is in it lifts the native splash from under it, so on iOS the join
 * is one picture replacing itself (Android's native splash is the white alone: there the face comes in with this). Then
 * it plays. Each antenna is three nested views, each link turning about its joint with the links under it; the light
 * moves inside a view clipped to the glass; a layer of FACE between the white and the face comes on at the cut. It is
 * all keys on one value on the native driver, so a busy JavaScript thread during start-up cannot stutter it. The
 * curtain lets go once the launch is over and the app has lifted it (liftLaunch, from SduiApp when there is a screen),
 * whichever comes later, and fades into the app. With Reduce Motion on, nothing moves: the face holds, then the black.
 *
 * The curtain draws behind a boundary of its own (the default export, at the end), because it sits outside the app's:
 * whatever goes wrong in it costs the launch and nothing else.
 *
 * LaunchStill is the launch's last frame standing still, the visor on black: the boot view between the launch and a
 * first screen, so the curtain fading onto it changes nothing.
 */
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { num } from "../sdui/knobs";
import { FACE, FADE_MS, GROUND, beatMs, beatTimes, hideNativeSplash, isLifted, launchKeys, liftLaunch, onLift, swing, type Keys } from "./launchCore";
import { RIG } from "./launchRig";

type Name = keyof typeof RIG.antennas;
/* eslint-disable @typescript-eslint/no-require-imports */
const ART = {
  face: require("../../assets/launch/base.png"),
  light: require("../../assets/launch/streaks.png"),
  antennas: {
    L: [require("../../assets/launch/antenna-L0.png"), require("../../assets/launch/antenna-L1.png"), require("../../assets/launch/antenna-L2.png")],
    R: [require("../../assets/launch/antenna-R0.png"), require("../../assets/launch/antenna-R1.png"), require("../../assets/launch/antenna-R2.png")],
  } as Record<Name, number[]>,
};
/* eslint-enable @typescript-eslint/no-require-imports */
/** Every image the curtain draws: the native splash is lifted once they are all in. */
const PARTS = 2 + Object.values(ART.antennas).flat().length;

/** Where the picture lands in a w x h view: scaled to cover it, centred, as iOS's native splash puts it. */
type Place = { k: number; x: number; y: number };
const cover = (w: number, h: number): Place => {
  const k = Math.max(w / RIG.size.w, h / RIG.size.h);
  return { k, x: (w - RIG.size.w * k) / 2, y: (h - RIG.size.h * k) / 2 };
};
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
const rect = (at: Place, b: Box) => ({ position: "absolute" as const, left: at.x + b.x * at.k, top: at.y + b.y * at.k, width: b.w * at.k, height: b.h * at.k });

type Turn = Animated.AnimatedInterpolation<string> | "0deg";

/** One antenna: three links, each a view the size of the antenna's box turning about its joint, the next inside it. */
function Antenna({ at, name, turns, onPart }: { at: Place; name: Name; turns: readonly Turn[]; onPart?: () => void }) {
  const a = RIG.antennas[name];
  const link = (i: number): ReactNode => {
    // about the joint: there from the view's middle, turn, and back
    const dx = (a.joints[i]![0] - a.box.x - a.box.w / 2) * at.k, dy = (a.joints[i]![1] - a.box.y - a.box.h / 2) * at.k;
    return (
      <Animated.View style={[styles.fill, { transform: [{ translateX: dx }, { translateY: dy }, { rotate: turns[i]! }, { translateX: -dx }, { translateY: -dy }] }]}>
        <Image source={ART.antennas[name][i]!} style={styles.fill} onLoad={onPart} />
        {i < 2 ? link(i + 1) : null}
      </Animated.View>
    );
  };
  return <View style={rect(at, a.box)}>{link(0)}</View>;
}

/**
 * The picture in its parts: the face, the light inside the glass (moved by `light`, picture px on screen), and, unless
 * `antennas` is false (on black they cannot be seen), the antennas with their links' turns.
 */
function Scene({ at, light, antennas, onPart }: {
  at: Place;
  light?: Animated.AnimatedInterpolation<number>;
  antennas: false | Record<Name, readonly Turn[]>;
  onPart?: () => void;
}) {
  const g = RIG.glass, l = RIG.streaks;
  return (
    <>
      <Image source={ART.face} style={rect(at, { x: 0, y: 0, ...RIG.size })} onLoad={onPart} />
      <View style={[rect(at, g), {
        overflow: "hidden",
        borderTopLeftRadius: g.rTop * at.k, borderTopRightRadius: g.rTop * at.k,
        borderBottomLeftRadius: g.rBottom * at.k, borderBottomRightRadius: g.rBottom * at.k,
      }]}>
        <Animated.Image source={ART.light} onLoad={onPart}
          style={[rect({ k: at.k, x: 0, y: 0 }, { x: l.x - g.x, y: l.y - g.y, w: l.w, h: l.h }), light ? { transform: [{ translateX: light }] } : null]} />
      </View>
      {antennas ? (Object.keys(RIG.antennas) as Name[]).map((n) => <Antenna key={n} at={at} name={n} turns={antennas[n]} onPart={onPart} />) : null}
    </>
  );
}

/** The launch's last frame, still: the visor on the head's black. */
export function LaunchStill() {
  const [at, setAt] = useState<Place | null>(null);
  const laid = (e: LayoutChangeEvent) => setAt(cover(e.nativeEvent.layout.width, e.nativeEvent.layout.height));
  return (
    <View style={[styles.ground, { backgroundColor: FACE }]} pointerEvents="none" onLayout={laid}>
      {at ? <Scene at={at} antennas={false} /> : null}
    </View>
  );
}

const STILL: Record<Name, readonly Turn[]> = { L: ["0deg", "0deg", "0deg"], R: ["0deg", "0deg", "0deg"] };

function Curtain() {
  const [gone, setGone] = useState(isLifted);
  const [at, setAt] = useState<Place | null>(null);
  const [still, setStill] = useState(false);
  // The beats, from the server's knobs where it set them, held inside their bounds (launchCore beatTimes). The
  // fallbacks are BEATS's (launchCore.test.ts holds them together); written out, so the knob manifest lists them. The
  // swing is worked out once, here, for the move and the visor beat (the light settles while the visor is alone).
  const { beats, keys } = useMemo(() => {
    const b = beatTimes({ holdMs: num("app.splash.holdMs", 150), moveMs: num("app.splash.moveMs", 1100), visorMs: num("app.splash.visorMs", 450) });
    return { beats: b, keys: launchKeys(b, swing(RIG.antennas, RIG.scale, b.moveMs + b.visorMs)) };
  }, []);
  // When the app opens whatever the launch is doing.
  const capMs = num("app.splash.maxHoldMs", 7000);
  const t = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const started = useRef(false);
  const parts = useRef(0);
  // It lets go when both are true: the launch is over (or will not play) and the app has lifted it.
  const over = useRef(false);
  const up = useRef(false);
  const letGo = useRef(() => {
    if (!over.current || !up.current) return;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => setGone(true));
  }).current;

  // Every part is on screen: the native splash can go, and the launch can play.
  const start = useRef(() => {
    if (started.current) return;
    started.current = true;
    requestAnimationFrame(() => {
      hideNativeSplash();
      if (isLifted()) { over.current = true; letGo(); return; }
      const ms = Math.min(beatMs(beats), capMs);
      Animated.timing(t, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: true })
        .start(() => { over.current = true; letGo(); });
    });
  }).current;
  const part = useRef(() => { parts.current += 1; if (parts.current >= PARTS) start(); }).current;

  useEffect(() => {
    if (gone) return;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (on) setStill(true); }, () => {});
    const late = setTimeout(start, 700);   // parts that never say they loaded still let the native splash go
    // Nothing holds the launch forever: the app's own floor (SduiApp) lifts it, and so does this, should the app
    // never get that far.
    const cap = setTimeout(() => { over.current = true; liftLaunch(); }, capMs);
    const off = onLift(() => { up.current = true; letGo(); });
    return () => { clearTimeout(late); clearTimeout(cap); off(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The keys on t, once the view's size says how big a picture px is.
  const play = useMemo(() => {
    if (!at) return null;
    const on = (k: Keys) => t.interpolate<number>({ ...k, extrapolate: "clamp" });
    const deg = (k: Keys) => t.interpolate<string>({ inputRange: k.inputRange, outputRange: k.outputRange.map((v) => `${v}deg`), extrapolate: "clamp" });
    return {
      cut: on(keys.cut),
      light: on({ inputRange: keys.light.inputRange, outputRange: keys.light.outputRange.map((v) => v * at.k) }),
      turns: { L: keys.turns.L!.map(deg), R: keys.turns.R!.map(deg) } satisfies Record<Name, readonly Turn[]>,
    };
  }, [at, keys, t]);

  if (gone) return null;
  return (
    <Animated.View style={[styles.ground, { opacity: fade }]} pointerEvents="none"
      onLayout={(e) => setAt(cover(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {/* The head's black, under the head: when it comes on, the head is gone into it and the visor is left. */}
      {play ? <Animated.View style={[styles.fill, { backgroundColor: FACE, opacity: play.cut }]} /> : null}
      {at && play ? <Scene at={at} light={still ? undefined : play.light} antennas={still ? STILL : play.turns} onPart={part} /> : null}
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
});

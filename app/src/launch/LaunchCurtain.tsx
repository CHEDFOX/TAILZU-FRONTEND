/**
 * THE LAUNCH, DRAWN: the splash's picture (the face in deep black with its red visor, as big as the app icon has it, on
 * white: its sides off the screen's edges, the head going on down past the bottom), then the white turns to the head's
 * own black, so the head goes into it and only the visor is left, and the app is there (launchCore.ts has the numbers).
 *
 * LaunchCurtain sits over the whole app from its first render. It draws the splash art over the whole screen the way
 * iOS's native splash does (scaled to cover, centred) on the same white, and once that is on screen it lifts the native
 * splash from under it, so on iOS the join is one picture replacing itself (Android's native splash is the white alone:
 * there the face comes in with this). Then the ground turns: a layer of FACE between the white and the art fades in. It
 * is all one value on the native driver, so a busy JavaScript thread during start-up cannot stutter it. The curtain
 * lets go once the turn is over and the app has lifted the launch (liftLaunch, from SduiApp when there is a screen),
 * whichever comes later, and fades into the app. The turn has no movement, only a colour changing, so it plays with
 * Reduce Motion on too (a dissolve is what Reduce Motion asks for in place of motion).
 *
 * The curtain draws behind a boundary of its own (the default export, at the end), because it sits outside the app's:
 * whatever goes wrong in it costs the launch and nothing else.
 *
 * LaunchStill is the turn's last frame standing still, the visor on black: the boot view between the launch and a
 * first screen, so the curtain fading onto it changes nothing.
 */
import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, View } from "react-native";
import { num } from "../sdui/knobs";
import { FACE, FADE_MS, GROUND, hideNativeSplash, isLifted, liftLaunch, onLift, turnKeys, turnMs, turnTimes } from "./launchCore";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SPLASH = require("../../assets/launch/splash.png");

/** The turn's last frame, still: the visor on the head's black. */
export function LaunchStill() {
  return (
    <View style={[styles.ground, { backgroundColor: FACE }]} pointerEvents="none">
      <Image source={SPLASH} style={styles.fill} resizeMode="cover" />
    </View>
  );
}

function Curtain() {
  const [gone, setGone] = useState(isLifted);
  // The beats, from the server's knobs where it set them, held inside their bounds (launchCore turnTimes). The
  // fallbacks are TURN's (launchCore.test.ts holds them together); written out, so the knob manifest lists them.
  const { beats, keys } = useMemo(() => {
    const b = turnTimes({ holdMs: num("app.splash.holdMs", 350), turnMs: num("app.splash.turnMs", 650), visorMs: num("app.splash.visorMs", 450) });
    return { beats: b, keys: turnKeys(b) };
  }, []);
  // When the app opens whatever the launch is doing.
  const capMs = num("app.splash.maxHoldMs", 7000);
  const t = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const started = useRef(false);
  // It lets go when both are true: the turn is over (or will not play) and the app has lifted the launch.
  const over = useRef(false);
  const up = useRef(false);
  const letGo = useRef(() => {
    if (!over.current || !up.current) return;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => setGone(true));
  }).current;

  // The art is on screen: the native splash can go, and the ground can turn.
  const start = useRef(() => {
    if (started.current) return;
    started.current = true;
    requestAnimationFrame(() => {
      hideNativeSplash();
      if (isLifted()) { over.current = true; letGo(); return; }
      const ms = Math.min(turnMs(beats), capMs);
      Animated.timing(t, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: true })
        .start(() => { over.current = true; letGo(); });
    });
  }).current;

  useEffect(() => {
    if (gone) return;
    const late = setTimeout(start, 500);   // art that never says it loaded still lets the native splash go
    // Nothing holds the launch forever: the app's own floor (SduiApp) lifts it, and so does this, should the app
    // never get that far.
    const cap = setTimeout(() => { over.current = true; liftLaunch(); }, capMs);
    const off = onLift(() => { up.current = true; letGo(); });
    return () => { clearTimeout(late); clearTimeout(cap); off(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (gone) return null;
  return (
    <Animated.View style={[styles.ground, { opacity: fade }]} pointerEvents="none">
      {/* The head's black, under the head: as it comes in, the head goes into it and the visor is left. */}
      <Animated.View style={[styles.fill, { backgroundColor: FACE, opacity: t.interpolate({ ...keys, extrapolate: "clamp" }) }]} />
      <Image source={SPLASH} style={styles.fill} resizeMode="cover" onLoad={start} />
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

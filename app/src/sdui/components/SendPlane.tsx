/**
 * THE "/" FIELD'S SEND KEY, AND THE PLANE ON IT.
 *
 * Send is an airplane seen from straight above, nose up (the server's own glyph: TAILZU-BACKEND glyphs.ts `send`, the same
 * path, so every send key in the app is one drawing). Here it flies:
 *
 *   landing    the key arrives with the first word typed, and the plane comes in from under the key's foot and rolls to a
 *              stop at its middle, slowing all the way, a touch bigger at first (it is still coming down towards the ground).
 *   take-off   a tap, or the keyboard's own send: the plane runs up and out over the key's top, quickening, growing a
 *              little as it climbs towards the eye above it. The words are sent when it has left, PLANE.takeoffMs later,
 *              which is short enough to read as the tap itself. The key is the runway and stays where it is; it clips the
 *              plane at its rim.
 *
 * The field takes the key away once the words are gone, so a take-off is normally the last thing the key does. When the
 * words stay (nothing was sent: a person still to be picked, say) the plane lands again.
 *
 * Reduce Motion, the server's `sdui.motion` switch and safe mode (safety.ts motionMode) all mean the same here: the plane
 * is simply there, and a send is sent at once.
 */
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { motionMode } from "../safety";

const INK = "#0a0a0a";
/** The airplane, on a 24 grid. TAILZU-BACKEND glyphs.ts `send` and TAILZU-DESKTOP mention.js hold the same path: change the three together. */
export const PLANE_PATH = "M12 1.8c1 0 1.6 1.4 1.6 3.2v4l8 6.6v1.9l-8-2.9-.3 4 2.7 2.3v1.3L12 21.2l-4 1v-1.3l2.7-2.3-.3-4-8 2.9v-1.9l8-6.6V5c0-1.8.6-3.2 1.6-3.2z";

/** The key and the flight: sizes in points, times in ms. `under` and `over` are how far past the middle the plane starts and ends. */
export const PLANE = { key: 36, glyph: 20, under: 30, over: -30, landMs: 900, takeoffMs: 210, near: 1.16 } as const;

/** Reduce Motion, followed live: the phone's own setting, or the server's `sdui.motion` / safe mode. */
function useStill(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setReduce(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v: boolean) => setReduce(!!v));
    return () => { live = false; sub?.remove?.(); };
  }, []);
  return reduce || motionMode() !== "on";
}

export interface SendPlaneHandle {
  /** Take off, and call `then` when the plane has left (at once where nothing moves). A second call while it is in the air is dropped. */
  fly(then: () => void): void;
}

export const SendPlane = forwardRef<SendPlaneHandle, { label: string; onSend: () => void }>(function SendPlane({ label, onSend }, ref) {
  const still = useStill();
  // Where the plane is along the runway (points down from the key's middle) and how near it is (its scale).
  const y = useRef(new Animated.Value(PLANE.under)).current;
  const near = useRef(new Animated.Value(PLANE.near)).current;
  const inAir = useRef(false);
  const here = useRef(true);
  const stillRef = useRef(still);
  stillRef.current = still;

  const land = () => {
    y.setValue(PLANE.under); near.setValue(PLANE.near);
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: PLANE.landMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(near, { toValue: 1, duration: PLANE.landMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  };

  // The key has just arrived: the plane lands on it. Where nothing moves it is parked at the middle from the first frame.
  useEffect(() => {
    here.current = true;
    if (stillRef.current) { y.setValue(0); near.setValue(1); } else land();
    return () => { here.current = false; y.stopAnimation(); near.stopAnimation(); };
    // Once, on arrival: a change of the Reduce Motion setting must not land the plane again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fly = (then: () => void) => {
    if (inAir.current) return;
    if (stillRef.current) { then(); return; }
    inAir.current = true;
    Animated.parallel([
      Animated.timing(y, { toValue: PLANE.over, duration: PLANE.takeoffMs, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(near, { toValue: PLANE.near, duration: PLANE.takeoffMs, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(() => {
      inAir.current = false;
      then();
      // Still here a moment later: the words were not sent after all, so the plane comes back down.
      setTimeout(() => { if (here.current && !inAir.current) land(); }, 60);
    });
  };
  useImperativeHandle(ref, () => ({ fly }));

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => fly(onSend)}
      style={({ pressed }) => ({ width: PLANE.key, height: PLANE.key, borderRadius: PLANE.key / 2, backgroundColor: INK, alignItems: "center", justifyContent: "center", overflow: "hidden", opacity: pressed ? 0.7 : 1 })}>
      <Animated.View style={{ transform: [{ translateY: y }, { scale: near }] }}>
        <Svg width={PLANE.glyph} height={PLANE.glyph} viewBox="0 0 24 24"><Path d={PLANE_PATH} fill="#fff" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Animated.View>
    </Pressable>
  );
});

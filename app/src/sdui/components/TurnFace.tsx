/**
 * TurnFace: THE BOT'S FACE, HELD LIKE A SMALL SOLID HEAD (the header's face, which opens the bot picker, and the big face on a
 * bot's empty chat). Put a finger on it and drag: it turns under the finger like a 3D head, any way and any number of times.
 * Let go and it swings slowly and smoothly back to facing you, a damped pendulum (turnFaceCore.ts has the physics and why).
 *
 *   props   source        the front: a media spec ({ asset: "LaunchFace" }, { asset: "LaunchFace.sea" }), as Image's.
 *           back          the back of the head, optional ({ asset: "LaunchHead" }): turn it round and this is what is there,
 *                         drawn as the head really looks from behind (the picture mirrored, the long antenna on the left).
 *           contentFit    default "contain".
 *           turn          { stiffness, damping, gain }, each optional; the knobs ui.TurnFace.stiffness / .damping / .gain are
 *                         what holds when the node says nothing (28, 7.5, 0.022).
 *           accessibilityLabel
 *   style   exactly an Image's (the header sends an absolutely positioned box bigger than its 30 pt slot).
 *   on      onPress: fire("press"), a tap on the face.
 *
 * AT REST IT IS THE IMAGE. Same box (the defaults below are Image.tsx's), same contentFit, and no transform at all (not even an
 * identity one), so the picture is drawn exactly as Image draws it, and the launch's own identical face flies to the same place.
 * The front keeps Image's hold (useFaceHeld): Xobe's red face is drawn at nothing while the launch is still flying to it.
 *
 * TAP AND TURN NEVER COLLIDE. One Race: the pan wakes only after the finger has moved 8 pt; the tap lives only while the finger
 * stays within 10 pt and for 600 ms. So a tap is a tap (it fires "press", and does not stop a face that is still settling:
 * nothing touches the physics until the pan has woken), and a drag never fires the press (the tap has failed by the time the
 * pan is awake, or the pan has taken over). The face has 10 pt of slop round it so a 30 pt picture is easy to grab. Inside a
 * scroll view (the empty chat) the pan wakes at 8 pt, before the scroll view's own ~10 pt, and once it has, the touch is its
 * own: Android's root view stops the parent intercepting, iOS lets the first recogniser to wake win.
 *
 * THE BACK. Two pictures stacked: the front, and the back turned 180 degrees about Y (the picture itself mirrored, because a
 * head seen from behind is the mirror of its front), each with backfaceVisibility hidden. On top of that the opacity of each
 * follows the sign of where the face's normal points (cos rx * cos ry; turnFaceCore.facing), because backfaceVisibility is
 * not reliable on every Android GPU when both axes turn. Both rules agree at every angle; either alone would do.
 *
 * ONE FRAME, ONE THREAD. The finger's worklets and the frame callback write shared values; the style reads them. The frame
 * callback runs only while the head is moving. JavaScript hears the press and, once, the haptic of a spin past a full turn.
 *
 * Reduce Motion, and a build with no gesture library (Expo Go): the plain picture in a Pressable. No turning, the tap works.
 */
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { NativeModules, Pressable, StyleSheet, TurboModuleRegistry, View, type ViewStyle } from "react-native";
import { Image as ExpoImage } from "expo-image";
import Animated, {
  runOnJS, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withSpring,
} from "react-native-reanimated";
import { resolveMedia } from "../../media/resolveMedia";
import { isFaceSource } from "../../launch/launchCore";
import { useFaceHeld } from "../../launch/useFaceHeld";
import * as K from "../knobs";
import { haptic } from "./haptic";
import type { CompProps } from "./props";
import {
  atRest, drag, facing, grab, newTurnState, release, S_HELD, S_RX, S_RY, step, takeSpin, turnConfig, wrap,
} from "./turnFaceCore";

type GestureLib = typeof import("react-native-gesture-handler");
let gestureLib: GestureLib | null | undefined;

/** react-native-gesture-handler when this binary has its native half, else null (the pattern bots/PullBot.tsx uses). */
function gestures(): GestureLib | null {
  if (gestureLib !== undefined) return gestureLib;
  try {
    const native = TurboModuleRegistry.get("RNGestureHandlerModule") ?? (NativeModules as Record<string, unknown>).RNGestureHandlerModule;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    gestureLib = native ? (require("react-native-gesture-handler") as GestureLib) : null;
  } catch {
    gestureLib = null;
  }
  return gestureLib;
}

/** The finger must move this far (pt) before it is a turn; past this far (pt) it can no longer be a tap. */
const TURN_AFTER = 8;
const TAP_WITHIN = 10;
/** A tap is over by here (ms). */
const TAP_MS = 600;
/** Reach round the picture that still takes the finger (pt). */
const SLOP = 10;
/** Perspective (pt): the nearer, the stronger the foreshortening. */
const PERSPECTIVE = 420;
/** The picture's lift while a finger holds it. */
const LIFT = 1.06;
const LIFT_SPRING = { damping: 14, stiffness: 320, mass: 0.6 } as const;

const FILL = StyleSheet.absoluteFillObject;
const ROOT: ViewStyle = { flex: 0 };
const MIRROR = { transform: [{ scaleX: -1 }] } as const;
const TURNED = { transform: [{ rotateY: "180deg" }] } as const;

/** A media spec as expo-image takes it, or null. */
function sourceOf(spec: unknown): any {
  if (spec == null) return null;
  const m = resolveMedia(spec as any);
  return m.kind === "uri" ? { uri: m.uri } : m.kind === "bundled" ? m.source : null;
}

/** The box Image gives a picture when the caller left a gap (Image.tsx, the same defaults and the reason for them). */
function boxOf(props: Record<string, any>, style: any): { base: Record<string, any>; radius: number } {
  const s = (StyleSheet.flatten(style as any) ?? {}) as Record<string, any>;
  const pinned = s.position === "absolute" && (s.top != null || s.bottom != null) && (s.left != null || s.right != null);
  const base: Record<string, any> = {};
  if (s.width == null && !pinned) base.width = "100%";
  if (s.aspectRatio == null && s.height == null && !pinned) base.aspectRatio = props.aspectRatio ?? K.num("ui.Image.aspectRatio", 1.6);
  const radius = Number(s.borderRadius ?? props.radius ?? K.num("ui.Image.radius", 10));
  return { base, radius };
}

export const TurnFace = (p: CompProps) => {
  const { props, style, node, fire } = p;
  const still = useReducedMotion();
  const held = useFaceHeld(isFaceSource(props.source));
  const front = sourceOf(props.source);
  const back = sourceOf(props.back);
  const { base, radius } = boxOf(props, style);
  const fit = (props.contentFit ?? "contain") as any;
  const hasPress = node.on?.onPress != null;
  const pressRef = useRef(fire);
  pressRef.current = fire;
  const onPress = useCallback(() => { void pressRef.current("press"); }, []);
  const label = typeof props.accessibilityLabel === "string" ? props.accessibilityLabel : undefined;
  const box = [ROOT, base, style] as any;

  // One accessible element, a button when it has a press; VoiceOver and TalkBack users never need to drag.
  const access: Record<string, any> = {
    accessible: true,
    accessibilityLabel: label,
    accessibilityRole: hasPress ? "button" : "image",
    ...(hasPress ? { accessibilityActions: [{ name: "activate" }], onAccessibilityAction: onPress, onAccessibilityTap: onPress } : null),
  };

  if (!front) return <View style={box} />;
  const G = still ? null : gestures();
  if (!G) {
    return (
      <Pressable style={box} onPress={hasPress ? onPress : undefined} hitSlop={SLOP} {...access}>
        <ExpoImage source={front} contentFit={fit} style={[FILL, { borderRadius: radius }, held ? { opacity: 0 } : null] as any} />
      </Pressable>
    );
  }
  return (
    <TurnLive
      G={G} box={box} access={access} front={front} back={back} fit={fit} radius={radius} held={held} onPress={onPress}
      turn={props.turn}
    />
  );
};

type LiveProps = {
  G: GestureLib; box: any; access: Record<string, any>; front: any; back: any; fit: any; radius: number; held: boolean;
  onPress: () => void; turn: unknown;
};

function TurnLive({ G, box, access, front, back, fit, radius, held, onPress, turn }: LiveProps) {
  const t = (turn && typeof turn === "object" ? turn : {}) as Record<string, unknown>;
  const cfgNow = turnConfig({
    stiffness: t.stiffness ?? K.num("ui.TurnFace.stiffness", 28),
    damping: t.damping ?? K.num("ui.TurnFace.damping", 7.5),
    gain: t.gain ?? K.num("ui.TurnFace.gain", 0.022),
  });
  const cfgKey = cfgNow.join(",");

  // The UI thread's state: the physics array, and the numbers the style reads.
  const S = useSharedValue<number[]>(newTurnState());
  const cfg = useSharedValue<number[]>(cfgNow);
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const face = useSharedValue(1);
  const lift = useSharedValue(1);
  useEffect(() => { cfg.value = cfgNow; }, [cfgKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the JS thread is told (stable, so the worklets that call them are made once).
  const loopRef = useRef<{ setActive: (on: boolean) => void } | null>(null);
  const startLoop = useCallback(() => { loopRef.current?.setActive(true); }, []);
  const stopLoop = useCallback(() => { loopRef.current?.setActive(false); }, []);
  const onSpin = useCallback(() => { haptic(K.str("app.haptics.turnFace", "light")); }, []);

  // The frame: only while the head is swinging home.
  const loop = useFrameCallback((f) => {
    "worklet";
    const s = S.value;
    const moving = step(s, cfg.value, (f.timeSincePreviousFrame ?? 16) / 1000);
    rx.value = wrap(s[S_RX]!);
    ry.value = wrap(s[S_RY]!);
    face.value = facing(s);
    if (takeSpin(s)) runOnJS(onSpin)();
    if (!moving) runOnJS(stopLoop)();
  }, false);
  loopRef.current = loop;

  const gesture = useMemo(() => {
    const pan = G.Gesture.Pan()
      .minDistance(TURN_AFTER)
      .hitSlop(SLOP)
      .shouldCancelWhenOutside(false)
      .onStart(() => {
        "worklet";
        grab(S.value);
        lift.value = withSpring(LIFT, LIFT_SPRING);
      })
      .onChange((e) => {
        "worklet";
        const s = S.value;
        drag(s, cfg.value, e.changeX, e.changeY, e.velocityX, e.velocityY);
        rx.value = wrap(s[S_RX]!);
        ry.value = wrap(s[S_RY]!);
        face.value = facing(s);
      })
      .onFinalize((e) => {
        "worklet";
        const s = S.value;
        if (s[S_HELD] !== 1) return;
        release(s, cfg.value, e.velocityX, e.velocityY);
        lift.value = withSpring(1, LIFT_SPRING);
        if (takeSpin(s)) runOnJS(onSpin)();
        runOnJS(startLoop)();
      });
    const tap = G.Gesture.Tap()
      .maxDistance(TAP_WITHIN)
      .maxDuration(TAP_MS)
      .hitSlop(SLOP)
      .onEnd((_e, ok) => {
        "worklet";
        if (ok) runOnJS(onPress)();
      });
    return G.Gesture.Race(pan, tap);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const turned = useAnimatedStyle(() => {
    if (lift.value === 1 && rx.value === 0 && ry.value === 0) return { transform: [] };
    return {
      transform: [
        { perspective: PERSPECTIVE }, { rotateX: `${rx.value}rad` }, { rotateY: `${ry.value}rad` }, { scale: lift.value },
      ],
    };
  });
  const frontShows = useAnimatedStyle(() => ({ opacity: face.value >= 0 ? 1 : 0 }));
  const backShows = useAnimatedStyle(() => ({ opacity: face.value < 0 ? 1 : 0 }));
  const hold = held ? { opacity: 0 } : null;
  const round = { borderRadius: radius };

  return (
    <G.GestureHandlerRootView style={box} {...access}>
      <G.GestureDetector gesture={gesture}>
        <Animated.View style={[FILL, turned]} collapsable={false}>
          <Animated.View style={[FILL, { backfaceVisibility: "hidden" }, frontShows]}>
            <ExpoImage source={front} contentFit={fit} style={[FILL, round, hold] as any} />
          </Animated.View>
          {back ? (
            <Animated.View style={[FILL, TURNED, { backfaceVisibility: "hidden" }, backShows]}>
              <ExpoImage source={back} contentFit={fit} style={[FILL, round, MIRROR] as any} />
            </Animated.View>
          ) : null}
        </Animated.View>
      </G.GestureDetector>
    </G.GestureHandlerRootView>
  );
}

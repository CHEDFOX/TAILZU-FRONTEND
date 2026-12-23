/**
 * TURNHEAD: THE BOT'S FACE THAT A FINGER TURNS, AS ONE COMPONENT (the server's shell/modeHead.ts `turnable`, for a build that says
 * TurnHead).
 *
 * The server also knows how to send the turn as data, built from the gesture and motion blocks; that only lives on a page sent
 * with those blocks, so a page too big for them (a long chat) used to lose it. This draws the same turn by itself, on any page:
 *   - at rest, its children: the face's own picture, the one the launch lands on;
 *   - turned, the angle under the finger, from the head rendered from every angle (`sheet`; turnHeadCore.ts says where);
 *   - let go, it springs home to face you (`k`, `damp`), as the server's turn does.
 * The drag and the sums run on the UI thread. Without the gesture library, or in safe mode, it is the still face.
 */
import React, { useMemo } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import type { CompProps } from "../components/props";
import { gestureLib } from "../gesture/lib";
import { gesturesOn } from "../safety";
import { atRest, rubberBand, sheetAt, sheetRows, specOf } from "./turnHeadCore";

export const TurnHead = ({ props, style, children, node, fire }: CompProps) => {
  const spec = useMemo(() => specOf(props), [props]);
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const w = Number(flat.width) || 44, h = Number(flat.height) || w;
  const sheet = typeof props?.sheet === "string" ? props.sheet : "";
  const x = useSharedValue(0), y = useSharedValue(0);
  const G = gestureLib();
  const tappable = !!node.on?.onPress;
  const tapped = () => { void fire("onPress"); };

  const sheetStyle = useAnimatedStyle(() => {
    const at = sheetAt(x.value, y.value, w, h, spec);
    return { opacity: atRest(x.value, y.value, spec) ? 0 : 1, transform: [{ translateX: at.left }, { translateY: at.top }] };
  });
  const restStyle = useAnimatedStyle(() => ({ opacity: atRest(x.value, y.value, spec) ? 1 : 0 }));

  const gesture = useMemo(() => {
    if (!G) return null;
    const home = { stiffness: spec.k, damping: 2 * spec.damp * Math.sqrt(spec.k), mass: 1 };
    const pan = G.Gesture.Pan()
      .onUpdate((e) => { x.value = rubberBand(e.translationX, spec); y.value = rubberBand(e.translationY, spec); })
      .onFinalize(() => { x.value = withSpring(0, home); y.value = withSpring(0, home); });
    if (!tappable) return pan;
    const tap = G.Gesture.Tap().onEnd((_e, ok) => { if (ok) runOnJS(tapped)(); });
    return G.Gesture.Exclusive(pan, tap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [G, spec, tappable]);

  if (!G || !gesture || !gesturesOn() || !sheet) return <View style={style}>{children}</View>;
  return (
    <G.GestureHandlerRootView style={style}>
      <G.GestureDetector gesture={gesture as never}>
        <View style={{ width: w, height: h, overflow: "hidden" }} collapsable={false}>
          <Animated.Image
            source={{ uri: sheet }} resizeMode="stretch"
            style={[{ position: "absolute", left: 0, top: 0, width: spec.cols * w, height: sheetRows(spec) * h }, sheetStyle]}
          />
          <Animated.View style={[StyleSheet.absoluteFill, restStyle]} pointerEvents="none">{children}</Animated.View>
        </View>
      </G.GestureDetector>
    </G.GestureHandlerRootView>
  );
};

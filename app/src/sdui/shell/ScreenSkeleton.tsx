/**
 * THE EMPTY VESSEL: the shape of the screen you are going to, drawn while it is still being fetched.
 *
 * SduiApp's `shown` keeps the PREVIOUS screen on display when the one being opened is not cached, on the reasoning
 * that "a flash of nothing is worse than a beat of something". That is true of the two options it had. It is not the
 * whole choice: leaving the old screen up means a tap changes nothing for as long as the fetch takes, so the tap
 * reads as not having registered — which is why people press again — and then the screen jumps.
 *
 * A skeleton is the third option and beats both. It answers the tap in the same frame, it says "a screen is coming
 * and here is roughly its shape", and when the real screen lands it replaces something the same size rather than
 * something different. The eye has nothing to re-learn.
 *
 * THE SHAPE IS THE SCREEN'S OWN LAYOUT, roughly. Talk is bubbles and an input pill, Activities is rows, the Wall is a
 * stack of boxes; the vessel for each draws that (skeletonKinds.ts: chat, list, grid), at the sizes, gaps and radii of
 * the real thing, so what lands replaces something the same size. Roughly is the word: blocks stand for text, never
 * the text. The server can re-shape any screen with the `ui.skeleton.kinds` knob, and a screen nobody has described
 * gets the generic page (a head, a title, a few cards), which promises only "a screen". The one thing a vessel must
 * not do is promise a layout and then deliver another, so a kind is only ever given to a screen that has that layout.
 * Everything is in the theme's own ink at low alpha, so it is the app's colour and never a grey borrowed from
 * somewhere else.
 *
 * It breathes, slowly, because a still skeleton reads as a screen that has finished loading and is simply empty.
 * With Reduce Motion on it holds still and sits a little stronger instead, which says the same thing without moving.
 */
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { skeletonKindFor } from "./skeletonKinds";

/**
 * One block of the vessel. React Native has no colour inheritance — no `currentColor`, no cascade — so the ink is
 * handed to every block rather than set once on a wrapper.
 */
type Op = Animated.AnimatedInterpolation<number> | number;
type Ink = { ink: string; o: Op };

function Bar({ h, w, r, ink, o, s }: Ink & { h: number; w: number | `${number}%`; r: number; s?: StyleProp<ViewStyle> }): React.ReactElement {
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: ink, opacity: o }, s]} />;
}

/** A card's outline, drawn in the same ink so the rows inside can be plain blocks. Clips what runs off the bottom. */
function Frame({ r, ink, o, children, s }: Ink & { r: number; children: React.ReactNode; s?: StyleProp<ViewStyle> }): React.ReactElement {
  return (
    <View style={[{ borderRadius: r, overflow: "hidden" }, s]}>
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: r, borderWidth: 1, borderColor: ink, opacity: o }} />
      {children}
    </View>
  );
}

/** Where the tab bar sits over the bottom of a screen, which Talk's box is pinned above (measured on a 390 x 844 phone). */
const TAB_CLEAR = 104;

/** A row of a list: round avatar, two lines of text, a time at the right (Activities, 61 tall in a rounded card). */
function ListRow({ ink, o, w1, w2 }: Ink & { w1: `${number}%`; w2: `${number}%` }): React.ReactElement {
  return (
    <View style={{ height: 61, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 15 }}>
      <Bar h={24} w={24} r={12} ink={ink} o={o} />
      <View style={{ flex: 1, gap: 7 }}>
        <Bar h={13} w={w1} r={6} ink={ink} o={o} />
        <Bar h={10} w={w2} r={5} ink={ink} o={o} />
      </View>
      <Bar h={10} w={34} r={5} ink={ink} o={o} />
    </View>
  );
}

function ListShape({ ink, o, pad }: Ink & { pad: number }): React.ReactElement {
  const rows: Array<[`${number}%`, `${number}%`]> = [["62%", "38%"], ["54%", "46%"], ["68%", "34%"], ["48%", "42%"], ["58%", "36%"], ["64%", "40%"]];
  return (
    <View style={{ flex: 1, paddingHorizontal: pad, paddingTop: 16, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 34 }}>
        <Bar h={24} w="46%" r={8} ink={ink} o={o} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Bar h={34} w={34} r={17} ink={ink} o={o} />
          <Bar h={34} w={34} r={17} ink={ink} o={o} />
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 30, marginBottom: 13 }}>
        <Bar h={11} w={80} r={5} ink={ink} o={o} />
        <Bar h={11} w={70} r={5} ink={ink} o={o} />
      </View>
      <Frame r={20} ink={ink} o={o}>
        {rows.slice(0, 6).map(([a, b], i) => <ListRow key={i} ink={ink} o={o} w1={a} w2={b} />)}
      </Frame>
      <Bar h={13} w={64} r={6} ink={ink} o={o} s={{ marginTop: 14 }} />
      <Bar h={11} w={52} r={5} ink={ink} o={o} s={{ marginTop: 34, marginBottom: 13 }} />
      <Frame r={20} ink={ink} o={o}>
        {rows.slice(0, 3).map(([a, b], i) => <ListRow key={i} ink={ink} o={o} w1={a} w2={b} />)}
      </Frame>
    </View>
  );
}

function ChatShape({ ink, o, dark, pad }: Ink & { dark: Op; pad: number }): React.ReactElement {
  // A bot turn: its small round face, then words on the page. A person's turn: an ink-filled bubble at the right.
  const bot = (lines: Array<`${number}%`>, k: number) => (
    <View key={k} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Bar h={20} w={20} r={10} ink={ink} o={o} />
        <Bar h={10} w={40} r={5} ink={ink} o={o} />
      </View>
      <View style={{ gap: 10 }}>{lines.map((w, i) => <Bar key={i} h={14} w={w} r={7} ink={ink} o={o} />)}</View>
    </View>
  );
  const me = (w: `${number}%`, h: number, k: number) => <Bar key={k} h={h} w={w} r={22} ink={ink} o={dark} s={{ alignSelf: "flex-end" }} />;
  return (
    <View style={{ flex: 1, paddingHorizontal: pad, paddingTop: 12, paddingBottom: TAB_CLEAR, overflow: "hidden" }}>
      <Bar h={36} w={110} r={18} ink={ink} o={o} s={{ marginLeft: 8 }} />
      <View style={{ flex: 1, justifyContent: "flex-end", gap: 22, paddingBottom: 18, overflow: "hidden" }}>
        {bot(["100%", "92%", "58%"], 0)}
        {me("54%", 40, 1)}
        {bot(["96%", "70%"], 2)}
        {me("62%", 62, 3)}
        {bot(["100%", "86%", "44%"], 4)}
      </View>
      <Frame r={31} ink={ink} o={o} s={{ height: 62 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 11 }}>
          <Bar h={36} w={36} r={18} ink={ink} o={o} />
          <Bar h={12} w="44%" r={6} ink={ink} o={o} />
          <Bar h={36} w={36} r={18} ink={ink} o={o} />
        </View>
      </Frame>
    </View>
  );
}

function GridShape({ ink, o, dark, pad }: Ink & { dark: Op; pad: number }): React.ReactElement {
  // The Wall: each post is a solid box (ink-black on the real screen) of its own height, 10 apart, full width.
  const heights = [155, 146, 184, 155, 170];
  return (
    <View style={{ flex: 1, paddingHorizontal: pad, paddingTop: 16, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 40, marginBottom: 6 }}>
        <Bar h={26} w={64} r={8} ink={ink} o={o} />
        <Bar h={40} w={110} r={20} ink={ink} o={o} />
      </View>
      <View style={{ gap: 10, marginTop: 16 }}>
        {heights.map((h, i) => <Bar key={i} h={h} w="100%" r={20} ink={ink} o={dark} />)}
      </View>
    </View>
  );
}

export function ScreenSkeleton({ ink, bg, pad, screenId, top = 0 }: {
  ink: string; bg: string; pad?: number; screenId?: string;
  /** The status bar's height when no app header is drawn above (a Bots page draws its own top): the page starts below it. */
  top?: number;
}): React.ReactElement {
  const kind = skeletonKindFor(screenId);
  const [still, setStill] = useState(false);
  const pulse = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (live) setStill(!!v); }).catch(() => { if (live) setStill(false); });
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => setStill(!!v));
    return () => { live = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    if (still) { pulse.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 760, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 760, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, pulse]);

  // The theme's own ink, carried at a low alpha so the vessel is the app's colour and never a grey from elsewhere.
  const o: Animated.AnimatedInterpolation<number> | number = still
    ? 0.14
    : pulse.interpolate({ inputRange: [0.55, 1], outputRange: [0.07, 0.16] });
  // The person's own bubbles and the Wall's black boxes are solid on the real screens, so they sit darker than the rest.
  const dark: Op = still ? 0.26 : pulse.interpolate({ inputRange: [0.55, 1], outputRange: [0.14, 0.28] });

  const wrap = (child: React.ReactElement) => (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: top }} accessibilityLabel="Loading" accessible>{child}</View>
  );
  if (kind === "chat") return wrap(<ChatShape ink={ink} o={o} dark={dark} pad={pad ?? 20} />);
  if (kind === "list") return wrap(<ListShape ink={ink} o={o} pad={pad ?? 20} />);
  if (kind === "grid") return wrap(<GridShape ink={ink} o={o} dark={dark} pad={pad ?? 20} />);

  const p = pad ?? 16;
  return (
    <View style={{ flex: 1, backgroundColor: bg, padding: p, paddingTop: p + 8 + top }} accessibilityLabel="Loading" accessible>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 22 }}>
        <Bar h={30} w={30} r={15} ink={ink} o={o} />
        <Bar h={22} w="42%" r={8} ink={ink} o={o} />
      </View>
      <View style={{ gap: 12 }}>
        <Bar h={86} w="100%" r={18} ink={ink} o={o} />
        <Bar h={86} w="100%" r={18} ink={ink} o={o} />
        <Bar h={86} w="100%" r={18} ink={ink} o={o} />
      </View>
    </View>
  );
}

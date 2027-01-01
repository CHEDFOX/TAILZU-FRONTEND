/**
 * A SHEET THE FINGER MOVES (types.ts DragSheetProps; capability "DragSheet"). Who liked a post on the Wall comes up in one.
 *
 *   { type: "DragSheet", props: { openWhen, detents?, head?, accessibilityLabel? }, on: { onDismiss }, style, children }
 *
 * A card from the bottom of the page, dragged from anywhere on it: up to open it further, down to shrink it, down past its smallest to
 * put it away. Fully open, its list scrolls; from the top of the list a pull down moves the card again, in the one movement. Whose a
 * finger's move is, where the card rests and where it lands are dragSheetCore.ts's; this file gives them a finger, a list and a card.
 *
 * ALL ON THE UI THREAD, as PullBot.tsx is: a pan runs together with the list's own scroll, and while the card takes the finger the list
 * is held where it was (`lock`: scrollTo in the same event, and a fling let go under it given no run). JavaScript hears one thing, that
 * the card has gone.
 *
 * THE CARD NEVER CHANGES SIZE. It is as tall as the most it may open to and stands lower: a short list leaves its foot out of sight, so
 * what lands in it later moves the card and never resizes it under the finger.
 *
 * Without the gesture library, or in safe mode (taps only), it is a still card: up in full, no handle, put away by its ×, a tap outside
 * it or Back. A screen reader gets it up in full too, since a row below the screen's edge cannot be read. Reduce Motion: Reanimated's
 * own default, every move is a cut; the finger still drags it.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, BackHandler, Platform, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation, Easing, runOnJS, runOnUI, scrollTo, useAnimatedProps, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle,
  useSharedValue, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CompProps } from "./props";
import { dimAt, landsAt, movedTo, restHeights, sheetTakes } from "./dragSheetCore";
import { evalCondition } from "../actions";
import { gestureLib } from "../gesture/lib";
import { gesturesOn } from "../safety";
import { color, txt } from "../knobs";

const FILL = { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 } as const;
const PAGE = { ...FILL, zIndex: 40 } as const;
/** The handle's own strip at the top of the card. */
const GRAB_H = 22;
const UP = { duration: 300, easing: Easing.out(Easing.cubic) } as const;
const DOWN = { duration: 220, easing: Easing.in(Easing.quad) } as const;
/** Let go: no bounce past where it lands, or the page would show under its foot. */
const LAND = { stiffness: 320, damping: 36, mass: 1, overshootClamping: true } as const;
/** How a fling in the list slows down: as the platform's own, or at once while the card has the finger. */
const FREE_RUN = Platform.OS === "ios" ? 0.998 : 0.985;

export const DragSheet = (p: CompProps): React.ReactElement | null => {
  const open = evalCondition(p.props?.openWhen, p.ctx);
  // Still drawn while it goes down; nothing at all once it is down. Drawn again only when `openWhen` turns true, not while it still
  // holds: a card just put away is gone before the page has written that it is.
  const [drawn, setDrawn] = useState(open);
  const [was, setWas] = useState(open);
  if (open !== was) { setWas(open); if (open) setDrawn(true); }
  const gone = useCallback(() => setDrawn(false), []);
  return drawn ? <Sheet {...p} open={open} gone={gone} /> : null;
};

function Sheet({ node, props, style, children, fire, open, gone }: CompProps & { open: boolean; gone: () => void }): React.ReactElement {
  const G = gesturesOn() ? gestureLib() : null;
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();

  // ---- what is measured: the page, the head, the list's content
  const [pageH, setPageH] = useState(0);
  const [headH, setHeadH] = useState(0);
  const [listH, setListH] = useState(0);
  const [reader, setReader] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (live) setReader(on); }, () => { if (live) setReader(false); });
    return () => { live = false; };
  }, []);
  const H = pageH || win.height;
  const asked = JSON.stringify(props?.detents ?? null);
  const tallest = useMemo(() => Math.max(1, ...restHeights(JSON.parse(asked) ?? undefined, H, NaN)), [asked, H]);
  const full = !G || reader === true;
  const rests = useMemo(() => {
    if (!pageH || !headH || !listH) return null;
    const r = restHeights(JSON.parse(asked) ?? undefined, pageH, headH + listH);
    return full ? r.slice(-1) : r;
  }, [asked, pageH, headH, listH, full]);

  // ---- the UI thread's: how far down the card is (dragSheetCore: 0 is fully open), its rests, and the list under the finger
  const y = useSharedValue(0);
  const stops = useSharedValue<number[]>([]);
  const scrollY = useSharedValue(0);
  /** Where the list is held while the card has the finger; -1 when the list is its own. */
  const lock = useSharedValue(-1);
  const fromHead = useSharedValue(false);
  const leaving = useSharedValue(false);

  // ---- away: down, then the page is told (unless it is the page that said so) and nothing is drawn
  const now = useRef({ open, fire, gone });
  now.current = { open, fire, gone };
  const landedAway = useCallback(() => {
    now.current.gone();
    if (now.current.open) void now.current.fire("onDismiss");
  }, []);
  const away = useCallback(() => {
    runOnUI(() => {
      "worklet";
      const n = stops.value.length;
      if (leaving.value) return;
      leaving.value = true;
      if (!n) { runOnJS(landedAway)(); return; }
      y.value = withTiming(stops.value[n - 1], DOWN, (done) => { if (done) runOnJS(landedAway)(); });
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- up, once it is known how tall it is; and kept as far up as it was when what is in it changes
  const key = rests ? rests.join(",") : "";
  const ready = !!rests && reader !== null;
  useEffect(() => {
    if (!ready || !rests) return;
    runOnUI((next: number[], up: boolean) => {
      "worklet";
      const was = stops.value;
      const top = next[next.length - 1];
      if (!was.length) {
        stops.value = next;
        y.value = top;
        if (up) y.value = withTiming(top - next[0], UP);
        return;
      }
      // Showing as much of itself as before, then on to the rest nearest that.
      const shows = was[was.length - 1] - y.value;
      stops.value = next;
      y.value = top - Math.min(top, shows);
      if (!leaving.value) y.value = withTiming(Math.min(top - next[0], landsAt(next, y.value, 0)), UP);
    })(rests, now.current.open);
  }, [key, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the page's own word: down when `openWhen` stops holding, and up again if it holds before it is down
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (!open) { away(); return; }
    runOnUI(() => {
      "worklet";
      const n = stops.value.length;
      leaving.value = false;
      if (n) y.value = withTiming(stops.value[n - 1] - stops.value[0], UP);
    })();
  }, [open, away]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { away(); return true; });
    return () => sub.remove();
  }, [away]);

  // ---- the list: where it is, and held there while the card has the finger
  const aref = useAnimatedRef<Animated.ScrollView>();
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      "worklet";
      const at = e.contentOffset.y;
      if (lock.value >= 0) {
        if (Math.abs(at - lock.value) > 0.5) scrollTo(aref, 0, lock.value, false);
        return;
      }
      scrollY.value = at;
    },
    onMomentumBegin: () => {
      "worklet";
      if (lock.value >= 0) scrollTo(aref, 0, lock.value, false);
    },
  });
  const run = useAnimatedProps(() => ({ decelerationRate: lock.value >= 0 ? 0 : FREE_RUN }));

  // ---- the finger
  const headAt = useSharedValue(0);
  useEffect(() => { headAt.value = headH; }, [headH]); // eslint-disable-line react-hooks/exhaustive-deps
  const gesture = useMemo(() => {
    if (!G) return null;
    const list = G.Gesture.Native();
    const pan = G.Gesture.Pan()
      .activeOffsetY([-6, 6])
      .failOffsetX([-24, 24])
      .simultaneousWithExternalGesture(list)
      .onBegin((e) => {
        "worklet";
        if (leaving.value || !stops.value.length) return;
        // Caught on its way, it stops under the finger.
        cancelAnimation(y);
        lock.value = -1;
        fromHead.value = e.y <= headAt.value;
      })
      .onChange((e) => {
        "worklet";
        const n = stops.value.length;
        if (leaving.value || !n) return;
        if (sheetTakes(y.value, e.changeY, scrollY.value, fromHead.value)) {
          if (lock.value < 0) lock.value = Math.max(0, scrollY.value);
          y.value = movedTo(y.value, e.changeY, stops.value[n - 1]);
          scrollTo(aref, 0, lock.value, false);
        } else {
          lock.value = -1;
        }
      })
      .onFinalize((e) => {
        "worklet";
        const n = stops.value.length;
        if (leaving.value || !n) return;
        // Fully open with the finger in the list: the fling is the list's.
        if (y.value <= 0.5 && lock.value < 0) return;
        const speed = lock.value >= 0 ? e.velocityY : 0;
        const to = landsAt(stops.value, y.value, speed);
        if (to >= stops.value[n - 1]) {
          leaving.value = true;
          y.value = withTiming(to, DOWN, (done) => { if (done) runOnJS(landedAway)(); });
          return;
        }
        y.value = withSpring(to, { ...LAND, velocity: speed }, (done) => { if (done) lock.value = -1; });
      });
    return { list, pan };
  }, [G]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what is drawn
  // (Out of sight until it is measured: the first frame of the way up is the card at the foot of the page.)
  const card = useAnimatedStyle(() => {
    const n = stops.value.length;
    return { transform: [{ translateY: n ? tallest - stops.value[n - 1] + y.value : tallest }] };
  }, [tallest]);
  const dim = useAnimatedStyle(() => ({ opacity: dimAt(stops.value, y.value) }));

  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, any>;
  const { gap, padding, paddingVertical, paddingBottom, ...own } = flat;
  const foot = Number(paddingBottom ?? paddingVertical ?? padding ?? 16) || 0;
  if (padding !== undefined && own.paddingHorizontal === undefined) own.paddingHorizontal = padding;
  const kids = React.Children.toArray(children);
  // (A blur the renderer drew behind the node's children is in front of them here, and stays with the head.)
  const split = kids.length - (node.children?.length ?? kids.length) + Math.max(0, Math.floor(Number(props?.head) || 0));

  const head = (
    <View onLayout={(e: LayoutChangeEvent) => setHeadH(Math.ceil(e.nativeEvent.layout.height))}>
      <View style={{ height: G ? GRAB_H : 16, alignItems: "center", justifyContent: "center" }}>
        {G ? <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: color("ui.DragSheet.handle", "#d4d4d4") }} /> : null}
      </View>
      {kids.slice(0, split)}
    </View>
  );
  const list = (
    <Animated.ScrollView
      ref={aref}
      style={{ flex: 1 }}
      onScroll={onScroll}
      scrollEventThrottle={16}
      animatedProps={run}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={(_w: number, h: number) => setListH(Math.ceil(h))}
      contentContainerStyle={{ gap, paddingTop: 6, paddingBottom: foot + insets.bottom }}
    >
      {kids.slice(split)}
    </Animated.ScrollView>
  );
  const label = typeof props?.accessibilityLabel === "string" ? props.accessibilityLabel : undefined;
  const sheet = (
    <Animated.View
      accessibilityViewIsModal
      accessibilityLabel={label}
      onAccessibilityEscape={away}
      style={[own, { position: "absolute", left: 0, right: 0, bottom: 0, height: tallest, overflow: "hidden" }, card]}
    >
      {head}
      {G && gesture ? <G.GestureDetector gesture={gesture.list}>{list}</G.GestureDetector> : list}
    </Animated.View>
  );
  const body = (
    <>
      <Animated.View style={[FILL, { backgroundColor: color("ui.DragSheet.dim", "#0a0a0a59") }, dim]}>
        <Pressable style={FILL} onPress={away} accessibilityRole="button" accessibilityLabel={txt("ui.DragSheet.close", "Close")} />
      </Animated.View>
      {G && gesture ? <G.GestureDetector gesture={gesture.pan}>{sheet}</G.GestureDetector> : sheet}
    </>
  );
  const onPage = (e: LayoutChangeEvent) => setPageH(Math.round(e.nativeEvent.layout.height));
  return G
    ? <G.GestureHandlerRootView style={PAGE} onLayout={onPage}>{body}</G.GestureHandlerRootView>
    : <View style={PAGE} onLayout={onPage}>{body}</View>;
}
